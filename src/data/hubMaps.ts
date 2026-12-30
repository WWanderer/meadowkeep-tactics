import type { HubMap, HubMapId, ObstacleVisualKind, TileSurfaceId, TileType } from '../types.ts';

function makeBaseGrid(w: number, h: number): TileType[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => 'floor'));
}

function makeSurfaceGrid(w: number, h: number, fill: TileSurfaceId): TileSurfaceId[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}

function createTownSquare(): HubMap {
  const w = 12;
  const h = 12;
  const tiles = makeBaseGrid(w, h);
  const surfaceMap = makeSurfaceGrid(w, h, 'grass');
  const obstacleVariants: Record<string, ObstacleVisualKind> = {};

  // Forge exterior front 3x3 corner footprint (rest of building overhangs outside grid)
  for (let y = 0; y <= 2; y++) {
    for (let x = 0; x <= 2; x++) {
      tiles[y][x] = 'wall';
      obstacleVariants[`${x},${y}`] = 'hidden';
    }
  }

  // Trees & rocks replacing legacy grey pillars
  const natureProps: Array<[number, number, ObstacleVisualKind]> = [
    [4, 0, 'tree_round'],
    [1, 7, 'tree_tall'],
    [8, 9, 'tree_round'],
    [0, 4, 'rock_cluster'],
    [11, 3, 'rock_cluster'],
    [3, 11, 'rock_cluster'],
  ];
  for (const [x, y, kind] of natureProps) {
    tiles[y][x] = 'wall';
    obstacleVariants[`${x},${y}`] = kind;
  }

  // Pond (2x2)
  tiles[9][1] = 'water';
  tiles[9][2] = 'water';
  tiles[10][1] = 'water';
  tiles[10][2] = 'water';

  // Barnaby's east-corner physical stall footprint (side crate + 2-tile counter)
  const stallWalls: Array<[number, number]> = [
    [11, 1],
    [9, 2],
    [10, 2],
  ];
  for (const [x, y] of stallWalls) {
    tiles[y][x] = 'wall';
    obstacleVariants[`${x},${y}`] = 'hidden';
  }

  // Full edge-to-edge gravel crossroads (including arms without exits yet)
  for (let y = 0; y < h; y++) {
    surfaceMap[y][5] = 'gravel';
    surfaceMap[y][6] = 'gravel';
  }
  for (let x = 0; x < w; x++) {
    surfaceMap[5][x] = 'gravel';
    surfaceMap[6][x] = 'gravel';
  }

  // North exit to Training Gym
  tiles[0][5] = 'exit';
  tiles[0][6] = 'exit';

  // East exit to Dungeon Gate
  tiles[5][11] = 'exit';
  tiles[6][11] = 'exit';

  return {
    id: 'town_square',
    name: 'Meadowkeep Square',
    width: w,
    height: h,
    tiles,
    backdropMode: 'blended',
    defaultSurface: 'grass',
    surfaceMap,
    obstacleVariants,
    spawnPos: { x: 5, y: 6 },
    npcs: [
      {
        id: 'npc_elder',
        name: 'Elder Mirelle',
        role: 'quest',
        pos: { x: 3, y: 4 },
        color: '#8e44ad',
        accentColor: '#f5e1ff',
        greeting: 'Welcome, tactician! The Woolling Hollow grows rowdy—check my quests before you head east.',
      },
      {
        id: 'npc_merchant',
        name: 'Barnaby',
        role: 'merchant',
        pos: { x: 9, y: 1 },
        facing: 'sw',
        hideBuiltInStall: true,
        interactCells: [{ x: 9, y: 3 }, { x: 10, y: 3 }, { x: 8, y: 2 }],
        color: '#d68910',
        accentColor: '#fff2cc',
        greeting: 'Finest caps, bows, and charms in the meadow! Spend your gold wisely.',
      },
    ],
    interactables: [
      {
        id: 'forge_door',
        kind: 'door',
        label: 'Enter Forge',
        triggerCells: [{ x: 2, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 1 }, { x: 1, y: 1 }],
        approachCells: [{ x: 3, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 3 }],
        arriveFacing: 'nw',
        targetMap: 'forge',
        targetSpawn: { x: 4, y: 6 },
      },
      {
        id: 'barnaby_stall',
        kind: 'npc_proxy',
        label: 'Barnaby — Merchant',
        triggerCells: [{ x: 9, y: 2 }, { x: 10, y: 2 }, { x: 11, y: 1 }],
        approachCells: [{ x: 9, y: 3 }, { x: 10, y: 3 }, { x: 8, y: 2 }],
        arriveFacing: 'ne',
        npcId: 'npc_merchant',
      },
    ],
    landmarks: [
      { id: 'forge_exterior', kind: 'forge_exterior', anchor: { x: 2, y: 2 }, interactableId: 'forge_door' },
      { id: 'barnaby_stall', kind: 'market_stall', anchor: { x: 10, y: 2 }, interactableId: 'barnaby_stall' },
    ],
    exits: [
      { pos: { x: 5, y: 0 }, targetMap: 'training_gym', targetSpawn: { x: 5, y: 10 }, label: 'To Training Gym' },
      { pos: { x: 6, y: 0 }, targetMap: 'training_gym', targetSpawn: { x: 6, y: 10 }, label: 'To Training Gym' },
      { pos: { x: 11, y: 5 }, targetMap: 'dungeon_gate', targetSpawn: { x: 1, y: 5 }, label: 'To Dungeon Gate' },
      { pos: { x: 11, y: 6 }, targetMap: 'dungeon_gate', targetSpawn: { x: 1, y: 6 }, label: 'To Dungeon Gate' },
    ],
  };
}

function createForgeInterior(): HubMap {
  const w = 8;
  const h = 8;
  const tiles = makeBaseGrid(w, h);
  const surfaceMap = makeSurfaceGrid(w, h, 'forge_stone');
  const obstacleVariants: Record<string, ObstacleVisualKind> = {};

  // Warm ochre sandstone work-apron around the anvil & doorway threshold
  for (let y = 1; y <= 3; y++) {
    for (let x = 2; x <= 4; x++) {
      surfaceMap[y][x] = 'cobble';
    }
  }
  surfaceMap[6][4] = 'cobble';
  surfaceMap[6][5] = 'cobble';

  // Blast furnace / smelter hood, molten vat & bellows
  for (const [x, y] of [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]]) {
    tiles[y][x] = 'wall';
    obstacleVariants[`${x},${y}`] = 'hidden';
  }
  // Perimeter workshop fixtures (rendered individually at exact 1x1 depth; uniform flat blocks in Tactical Mode)
  for (const [x, y] of [[4, 0], [6, 0], [0, 2], [0, 4], [0, 6]]) {
    tiles[y][x] = 'wall';
    obstacleVariants[`${x},${y}`] = 'hidden';
  }

  // Glowing exit back to Meadowkeep Square
  tiles[7][4] = 'exit';
  tiles[7][5] = 'exit';

  return {
    id: 'forge',
    name: 'Meadowkeep Forge',
    width: w,
    height: h,
    tiles,
    backdropMode: 'void',
    defaultSurface: 'forge_stone',
    surfaceMap,
    obstacleVariants,
    spawnPos: { x: 4, y: 6 },
    npcs: [
      {
        id: 'npc_anvil',
        name: 'Gear Anvil',
        role: 'anvil',
        pos: { x: 3, y: 2 },
        color: '#5d6d7e',
        accentColor: '#d6dbdf',
        greeting: 'Equip your heroes and tune their stats before entering the dungeon.',
      },
    ],
    landmarks: [
      { id: 'forge_walls', kind: 'forge_cutaway_walls', anchor: { x: 0, y: 0 } },
      { id: 'forge_smelter', kind: 'forge_smelter', anchor: { x: 1, y: 1 } },
    ],
    exits: [
      { pos: { x: 4, y: 7 }, targetMap: 'town_square', targetSpawn: { x: 3, y: 2 }, label: 'To Meadowkeep Square' },
      { pos: { x: 5, y: 7 }, targetMap: 'town_square', targetSpawn: { x: 3, y: 2 }, label: 'To Meadowkeep Square' },
    ],
  };
}

function createDungeonGate(): HubMap {
  const w = 12;
  const h = 12;
  const tiles = makeBaseGrid(w, h);

  // Ancient mossy pillars around the gate
  tiles[1][7] = 'wall';
  tiles[2][8] = 'wall';
  tiles[8][6] = 'wall';
  tiles[8][8] = 'wall';
  tiles[1][1] = 'water';
  tiles[1][2] = 'water';
  tiles[10][2] = 'water';
  tiles[10][3] = 'water';

  // West exit back to Town
  tiles[5][0] = 'exit';
  tiles[6][0] = 'exit';

  // Dungeon portal
  tiles[5][9] = 'portal';

  return {
    id: 'dungeon_gate',
    name: 'Woolling Hollow Gate',
    width: w,
    height: h,
    tiles,
    spawnPos: { x: 2, y: 5 },
    npcs: [
      {
        id: 'npc_warden',
        name: 'Warden Korin',
        role: 'warden',
        pos: { x: 5, y: 3 },
        color: '#2e86de',
        accentColor: '#d6ecff',
        greeting: 'Five rooms stand between you and the Royal Gobking. Step into the portal when ready!',
      },
    ],
    exits: [
      { pos: { x: 0, y: 5 }, targetMap: 'town_square', targetSpawn: { x: 10, y: 5 }, label: 'Back to Town' },
      { pos: { x: 0, y: 6 }, targetMap: 'town_square', targetSpawn: { x: 10, y: 6 }, label: 'Back to Town' },
    ],
    portal: { pos: { x: 9, y: 5 }, label: 'Enter Woolling Hollow' },
  };
}

function createTrainingGym(): HubMap {
  const w = 12;
  const h = 12;
  const tiles = makeBaseGrid(w, h);

  // Decorative corners & training pillars
  tiles[0][0] = 'wall';
  tiles[0][1] = 'wall';
  tiles[0][10] = 'wall';
  tiles[0][11] = 'wall';
  tiles[2][2] = 'wall';
  tiles[2][9] = 'wall';

  // South exit back to Town
  tiles[11][5] = 'exit';
  tiles[11][6] = 'exit';

  return {
    id: 'training_gym',
    name: 'Training Gym',
    width: w,
    height: h,
    tiles,
    spawnPos: { x: 5, y: 10 },
    npcs: [
      {
        id: 'npc_trainer',
        name: 'Master Garrik',
        role: 'trainer',
        pos: { x: 5, y: 4 },
        color: '#c0392b',
        accentColor: '#fadbd8',
        greeting: 'Step onto the mat! Pick your punching bags and test any build or spell combo.',
      },
    ],
    exits: [
      { pos: { x: 5, y: 11 }, targetMap: 'town_square', targetSpawn: { x: 5, y: 1 }, label: 'Back to Town' },
      { pos: { x: 6, y: 11 }, targetMap: 'town_square', targetSpawn: { x: 6, y: 1 }, label: 'Back to Town' },
    ],
  };
}

export const HUB_MAPS: Record<HubMapId, HubMap> = {
  town_square: createTownSquare(),
  forge: createForgeInterior(),
  dungeon_gate: createDungeonGate(),
  training_gym: createTrainingGym(),
};

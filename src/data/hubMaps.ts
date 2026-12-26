import type { HubMap, TileType } from '../types.ts';

function makeBaseGrid(w: number, h: number): TileType[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => 'floor' as TileType));
}

function createTownSquare(): HubMap {
  const w = 12;
  const h = 12;
  const tiles = makeBaseGrid(w, h);

  // Decorative corners & pond
  tiles[0][0] = 'wall';
  tiles[0][1] = 'wall';
  tiles[1][0] = 'wall';
  tiles[10][1] = 'water';
  tiles[10][2] = 'water';
  tiles[9][1] = 'water';
  tiles[9][2] = 'water';
  tiles[2][8] = 'wall';
  tiles[2][9] = 'wall';
  tiles[10][9] = 'wall';

  // East exit to Dungeon Gate
  tiles[5][11] = 'exit';
  tiles[6][11] = 'exit';

  return {
    id: 'town_square',
    name: 'Meadowkeep Square',
    width: w,
    height: h,
    tiles,
    spawnPos: { x: 4, y: 6 },
    npcs: [
      {
        id: 'npc_elder',
        name: 'Elder Mirelle',
        role: 'quest',
        pos: { x: 3, y: 3 },
        color: '#8e44ad',
        accentColor: '#f5e1ff',
        greeting: 'Welcome, tactician! The Woolling Hollow grows rowdy—check my quests before you head east.',
      },
      {
        id: 'npc_merchant',
        name: 'Barnaby',
        role: 'merchant',
        pos: { x: 7, y: 3 },
        color: '#d68910',
        accentColor: '#fff2cc',
        greeting: 'Finest caps, bows, and charms in the meadow! Spend your gold wisely.',
      },
      {
        id: 'npc_anvil',
        name: 'Gear Anvil',
        role: 'anvil',
        pos: { x: 7, y: 8 },
        color: '#5d6d7e',
        accentColor: '#d6dbdf',
        greeting: 'Equip your heroes and tune their stats before entering the dungeon.',
      },
    ],
    exits: [
      { pos: { x: 11, y: 5 }, targetMap: 'dungeon_gate', targetSpawn: { x: 1, y: 5 }, label: 'To Dungeon Gate' },
      { pos: { x: 11, y: 6 }, targetMap: 'dungeon_gate', targetSpawn: { x: 1, y: 6 }, label: 'To Dungeon Gate' },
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

export const HUB_MAPS: Record<'town_square' | 'dungeon_gate', HubMap> = {
  town_square: createTownSquare(),
  dungeon_gate: createDungeonGate(),
};

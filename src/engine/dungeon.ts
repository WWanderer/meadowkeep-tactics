import { BLESSINGS } from '../data/blessings.ts';
import { ENEMIES } from '../data/enemies.ts';
import { rollLootItem } from '../data/items.ts';
import type { Blessing, CombatState, CombatUnit, EnemyKind, GearItem, GridPos, Hero, TileType } from '../types.ts';
import { getReachableCells } from './grid.ts';
import { posKey } from './iso.ts';
import { getEffectiveStats } from './progression.ts';

export const TOTAL_DUNGEON_ROOMS = 5;

const ROOM_NAMES = [
  'Mossy Clearing',
  'Bramble Brook',
  'Goblin Outpost',
  'Shaman Hollow',
  'Throne of the Gobking',
];

function createEmptyArena(w: number, h: number): TileType[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => 'floor' as TileType));
}

function isArenaConnected(tiles: TileType[][], prepTiles: GridPos[], enemySpots: GridPos[]): boolean {
  const start = prepTiles[0];
  if (!start) return false;
  const reach = getReachableCells(start, 200, tiles, new Set<string>());
  const reachableKeys = new Set(reach.keys());
  reachableKeys.add(posKey(start));
  for (const p of prepTiles) {
    if (!reachableKeys.has(posKey(p))) return false;
  }
  for (const e of enemySpots) {
    if (!reachableKeys.has(posKey(e))) return false;
  }
  return true;
}

function getRoomEnemies(roomIndex: number): EnemyKind[] {
  if (roomIndex === 0) return ['wooling', 'wooling', 'slime'];
  if (roomIndex === 1) return ['wooling', 'slime', 'slime', 'goblin'];
  if (roomIndex === 2) return ['goblin', 'goblin', 'slime', 'shaman'];
  if (roomIndex === 3) return ['goblin', 'goblin', 'shaman', 'slime', 'wooling'];
  return ['gobking', 'goblin', 'shaman'];
}

function createHeroUnit(hero: Hero, pos: GridPos, blessings: Blessing[]): CombatUnit {
  const stats = getEffectiveStats(hero, blessings);
  let startShield = 0;
  let pushDamageMult = 1;
  let rangeBonus = 0;
  let lifestealPct = 0;
  let healBonusPct = 0;
  let damageBonusPct = 0;
  let roundStartHeal = 0;
  let apOnKill = 0;

  for (const b of blessings) {
    const m = b.modifier;
    if (m.startShield) startShield += m.startShield;
    if (m.pushDamageMult) pushDamageMult += m.pushDamageMult;
    if (m.rangeBonus) rangeBonus += m.rangeBonus;
    if (m.lifestealPct) lifestealPct += m.lifestealPct;
    if (m.healBonusPct) healBonusPct += m.healBonusPct;
    if (m.damageBonusPct) damageBonusPct += m.damageBonusPct;
    if (m.roundStartHeal) roundStartHeal += m.roundStartHeal;
    if (m.apOnKill) apOnKill += m.apOnKill;
  }

  return {
    id: hero.id,
    name: hero.name,
    team: 'player',
    heroId: hero.id,
    classId: hero.classId,
    color: hero.color,
    accentColor: hero.accentColor,
    pos: { ...pos },
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    shield: startShield,
    ap: stats.ap,
    maxAp: stats.ap,
    mp: stats.mp,
    maxMp: stats.mp,
    physical: stats.physical,
    magical: stats.magical,
    armor: stats.armor,
    initiative: stats.initiative,
    rangeBonus,
    lifestealPct,
    healBonusPct,
    damageBonusPct,
    pushDamageMult,
    roundStartHeal,
    apOnKill,
    spellIds: [...hero.spellIds],
    cooldowns: {},
    castsThisTurn: {},
    buffs: [],
    alive: true,
  };
}

function createEnemyUnit(kind: EnemyKind, index: number, roomIndex: number, pos: GridPos): CombatUnit {
  const tpl = ENEMIES[kind];
  const scale = 1 + roomIndex * 0.1;
  const maxHp = Math.round(tpl.baseStats.maxHp * scale);
  return {
    id: `enemy_${kind}_${index}`,
    name: tpl.name,
    team: 'enemy',
    enemyKind: kind,
    isBoss: tpl.isBoss,
    color: tpl.color,
    accentColor: tpl.accentColor,
    pos: { ...pos },
    hp: maxHp,
    maxHp,
    shield: tpl.isBoss ? 25 : 0,
    ap: tpl.baseStats.ap,
    maxAp: tpl.baseStats.ap,
    mp: tpl.baseStats.mp,
    maxMp: tpl.baseStats.mp,
    physical: Math.round(tpl.baseStats.physical * scale),
    magical: Math.round(tpl.baseStats.magical * scale),
    armor: tpl.baseStats.armor,
    initiative: tpl.baseStats.initiative + (index % 3) * 2,
    rangeBonus: 0,
    lifestealPct: 0,
    healBonusPct: 0,
    damageBonusPct: 0,
    pushDamageMult: 1,
    roundStartHeal: 0,
    apOnKill: 0,
    spellIds: [...tpl.spellIds],
    cooldowns: {},
    castsThisTurn: {},
    buffs: [],
    alive: true,
    xpReward: Math.round(tpl.xpReward * scale),
    goldReward: Math.round(tpl.goldReward * scale),
    preferredRange: tpl.preferredRange,
  };
}

export function generateDungeonRoom(
  roomIndex: number,
  party: Hero[],
  blessings: Blessing[],
): CombatState {
  const w = 11;
  const h = 11;
  const isBossRoom = roomIndex === TOTAL_DUNGEON_ROOMS - 1;

  const prepTiles: GridPos[] = [
    { x: 1, y: 2 }, { x: 1, y: 4 }, { x: 1, y: 6 }, { x: 1, y: 8 },
    { x: 2, y: 3 }, { x: 2, y: 5 }, { x: 2, y: 7 }, { x: 2, y: 2 },
  ];

  const enemySpots: GridPos[] = isBossRoom
    ? [{ x: 8, y: 5 }, { x: 7, y: 2 }, { x: 7, y: 8 }]
    : [
        { x: 8, y: 2 }, { x: 8, y: 5 }, { x: 8, y: 8 },
        { x: 7, y: 3 }, { x: 7, y: 7 }, { x: 9, y: 4 },
      ];

  let tiles = createEmptyArena(w, h);
  for (let attempt = 0; attempt < 25; attempt++) {
    tiles = createEmptyArena(w, h);
    // Symmetric tactical pillars + water hazards
    const wallCount = isBossRoom ? 4 : 6 + (attempt % 2 === 0 ? 0 : 1);
    let placed = 0;
    while (placed < wallCount) {
      const rx = 3 + Math.floor(Math.random() * 4);
      const ry = 1 + Math.floor(Math.random() * (h - 2));
      if (tiles[ry][rx] !== 'floor') continue;
      tiles[ry][rx] = 'wall';
      placed++;
    }
    const waterCount = isBossRoom ? 2 : 3;
    let wPlaced = 0;
    while (wPlaced < waterCount) {
      const rx = 3 + Math.floor(Math.random() * 5);
      const ry = 1 + Math.floor(Math.random() * (h - 2));
      if (tiles[ry][rx] !== 'floor') continue;
      tiles[ry][rx] = 'water';
      wPlaced++;
    }
    if (isArenaConnected(tiles, prepTiles, enemySpots)) break;
  }

  const heroSpawns = [prepTiles[0], prepTiles[1], prepTiles[2], prepTiles[3]];
  const heroUnits = party.map((h, idx) => createHeroUnit(h, heroSpawns[idx % heroSpawns.length], blessings));
  const enemyKinds = getRoomEnemies(roomIndex);
  const enemyUnits = enemyKinds.map((kind, idx) => createEnemyUnit(kind, idx, roomIndex, enemySpots[idx]));

  return {
    roomIndex,
    totalRooms: TOTAL_DUNGEON_ROOMS,
    roomName: ROOM_NAMES[roomIndex] ?? `Chamber ${roomIndex + 1}`,
    isBossRoom,
    width: w,
    height: h,
    tiles,
    prepTiles,
    units: [...heroUnits, ...enemyUnits],
    turnOrder: [],
    activeIndex: 0,
    round: 0,
    phase: 'prep',
    defeatedEnemies: [],
  };
}

export function rollBlessingChoices(ownedBlessingIds: string[]): Blessing[] {
  const pool = BLESSINGS.filter((b) => !ownedBlessingIds.includes(b.id));
  const shuffled = [...(pool.length >= 3 ? pool : BLESSINGS)].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3);
}

export interface RoomRewards {
  gold: number;
  xp: number;
  loot: GearItem | null;
}

export function calcRoomRewards(state: CombatState): RoomRewards {
  const enemies = state.units.filter((u) => u.team === 'enemy');
  const gold = enemies.reduce((s, e) => s + (e.goldReward ?? 10), 0);
  const xp = enemies.reduce((s, e) => s + (e.xpReward ?? 20), 0);
  const dropChance = state.isBossRoom ? 1.0 : 0.65;
  const loot = Math.random() < dropChance ? rollLootItem(state.roomIndex, state.isBossRoom) : null;
  return { gold, xp, loot };
}

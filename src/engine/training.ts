import {
  type CombatState,
  type CombatUnit,
  type GridPos,
  type Hero,
  type TileType,
  type TrainingConfig,
  zeroElementStats,
} from '../types.ts';
import { createHeroUnit } from './dungeon.ts';

export const TRAINING_ARENA_SIZE = 12;

export const TRAINING_PILLARS: GridPos[] = [
  { x: 3, y: 3 },
  { x: 8, y: 3 },
  { x: 3, y: 8 },
  { x: 8, y: 8 },
];

export const DEFAULT_TRAINING_CONFIG: TrainingConfig = {
  bagCount: 1,
  bagHp: 1000,
  bagResPct: 0,
};

const VALID_BAG_COUNTS = new Set<TrainingConfig['bagCount']>([1, 2, 3, 4]);
const VALID_BAG_HPS = new Set<TrainingConfig['bagHp']>([100, 1000, 5000, 10000]);
const VALID_BAG_RES = new Set<TrainingConfig['bagResPct']>([0, 25, 50]);

export function normalizeTrainingConfig(partial?: Partial<TrainingConfig>): TrainingConfig {
  const count = partial?.bagCount;
  const hp = partial?.bagHp;
  const res = partial?.bagResPct;
  return {
    bagCount: count && VALID_BAG_COUNTS.has(count) ? count : DEFAULT_TRAINING_CONFIG.bagCount,
    bagHp: hp && VALID_BAG_HPS.has(hp) ? hp : DEFAULT_TRAINING_CONFIG.bagHp,
    bagResPct: res !== undefined && VALID_BAG_RES.has(res) ? res : DEFAULT_TRAINING_CONFIG.bagResPct,
  };
}

function createTrainingBagUnit(index: number, total: number, pos: GridPos, hp: number, resPct: number): CombatUnit {
  return {
    id: `training_bag_${index + 1}`,
    name: total === 1 ? 'Punching Bag' : `Punching Bag ${index + 1}`,
    team: 'enemy',
    level: 1,
    isTrainingDummy: true,
    color: '#a16207',
    accentColor: '#fef08a',
    pos: { ...pos },
    hp,
    maxHp: hp,
    shield: 0,
    ap: 0,
    maxAp: 0,
    mp: 0,
    maxMp: 0,
    elem: zeroElementStats(),
    res: {
      earth: resPct,
      wind: resPct,
      fire: resPct,
      water: resPct,
      light: resPct,
      dark: resPct,
    },
    guile: 0,
    initiative: 0,
    rangeBonus: 0,
    lifestealPct: 0,
    healBonusPct: 0,
    damageBonusPct: 0,
    pushDamageMult: 1,
    roundStartHeal: 0,
    apOnKill: 0,
    spellIds: [],
    cooldowns: {},
    castsThisTurn: {},
    buffs: [],
    statuses: [],
    alive: true,
  };
}

export function createTrainingCombat(party: Hero[], config?: Partial<TrainingConfig>): CombatState {
  const cfg = normalizeTrainingConfig(config);
  const size = TRAINING_ARENA_SIZE;
  const tiles: TileType[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => 'floor'),
  );
  for (const p of TRAINING_PILLARS) {
    tiles[p.y][p.x] = 'wall';
  }

  const prepTiles: GridPos[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (tiles[y][x] === 'floor') prepTiles.push({ x, y });
    }
  }

  const heroSpawns: GridPos[] = [
    { x: 4, y: 9 },
    { x: 5, y: 9 },
    { x: 6, y: 9 },
    { x: 7, y: 9 },
  ];
  const bagSpawns: GridPos[] = [
    { x: 5, y: 3 },
    { x: 6, y: 3 },
    { x: 4, y: 4 },
    { x: 7, y: 4 },
  ];

  const heroUnits = party
    .slice(0, heroSpawns.length)
    .map((hero, i) => createHeroUnit(hero, heroSpawns[i], []));
  const bagUnits = Array.from({ length: cfg.bagCount }, (_, i) =>
    createTrainingBagUnit(i, cfg.bagCount, bagSpawns[i], cfg.bagHp, cfg.bagResPct),
  );

  return {
    roomIndex: 0,
    totalRooms: 1,
    roomName: 'Training Gym',
    isBossRoom: false,
    isTraining: true,
    width: size,
    height: size,
    tiles,
    prepTiles,
    units: [...heroUnits, ...bagUnits],
    turnOrder: [],
    activeIndex: 0,
    round: 1,
    phase: 'prep',
    defeatedEnemies: [],
    zones: [],
    logGroups: [],
  };
}

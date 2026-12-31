import { BIOMES } from '../data/biomes.ts';
import { BLESSINGS } from '../data/blessings.ts';
import { DIFFICULTIES, DUNGEONS } from '../data/dungeons.ts';
import { rollLootItem } from '../data/items.ts';
import {
  type ArenaSilhouette,
  type Blessing,
  type CombatState,
  type CombatUnit,
  type DifficultyId,
  type DungeonId,
  type EnemyKind,
  type GearItem,
  type GridPos,
  type GuileTier,
  type Hero,
  type MapArchetype,
  type MaterialId,
} from '../types.ts';
import { generateTacticalArena, selectArenaSilhouette } from './mapGen.ts';
import { generateProceduralMonster, rollRoomArchetypes } from './monsterGen.ts';
import { getActiveSetBonuses, getEffectiveStats, rollMaterialDrops } from './progression.ts';

export const TOTAL_DUNGEON_ROOMS = 5;

const GUILE_GROWTH_PER_LEVEL: Record<GuileTier, number> = {
  low: 0.5,
  boss: 1.2,
  specialist: 2.5,
};

export function rollEnemyRes(
  base: number,
  enemyLevel: number,
  isBoss: boolean,
  diffResBonus: number,
  rng: () => number = Math.random,
): number {
  const jitter = isBoss ? 0 : Math.floor(rng() * 9) - 4; // -4..+4
  if (base < 0) {
    // Weaknesses ALWAYS stay negative so elemental counter-play remains rewarding
    return Math.max(-45, Math.min(-10, base + jitter));
  }
  const growthPerLvl = base >= 25 ? 2.0 : 1.5;
  return Math.round(base + (Math.max(1, enemyLevel) - 1) * growthPerLvl + diffResBonus + jitter);
}

export function calcEnemyGuile(baseGuile: number, tier: GuileTier, enemyLevel: number): number {
  return Math.round(baseGuile + (Math.max(1, enemyLevel) - 1) * GUILE_GROWTH_PER_LEVEL[tier]);
}

function sumBlessingModifiers(blessings: Blessing[], setBonus: ReturnType<typeof getActiveSetBonuses>) {
  const mods = {
    startShield: setBonus.startShield,
    pushDamageMult: 1,
    rangeBonus: 0,
    lifestealPct: 0,
    healBonusPct: setBonus.healBonusPct,
    damageBonusPct: setBonus.damageBonusPct,
    roundStartHeal: 0,
    apOnKill: 0,
    poisonMult: 0,
    poisonDurationBonus: 0,
    trapDamageMult: 0,
    trapPushBonus: 0,
    glyphDurationBonus: 0,
    glyphEffectMult: 0,
    vulnerableExtraPct: 0,
    lockTaxReduction: 0,
    collisionVulnerable: false,
  };
  for (const b of blessings) {
    const m = b.modifier;
    const keys = [
      'startShield', 'pushDamageMult', 'rangeBonus', 'lifestealPct', 'healBonusPct',
      'damageBonusPct', 'roundStartHeal', 'apOnKill', 'poisonMult', 'poisonDurationBonus',
      'trapDamageMult', 'trapPushBonus', 'glyphDurationBonus', 'glyphEffectMult',
      'vulnerableExtraPct', 'lockTaxReduction',
    ] as const;
    for (const k of keys) {
      const val = m[k];
      if (val) mods[k] += val;
    }
    if (m.collisionVulnerable) mods.collisionVulnerable = true;
  }
  return mods;
}

export function createHeroUnit(
  hero: Hero,
  pos: GridPos,
  blessings: Blessing[],
  startingHp?: number,
): CombatUnit {
  const stats = getEffectiveStats(hero, blessings);
  const setBonus = getActiveSetBonuses(hero);
  const {
    startShield,
    pushDamageMult,
    rangeBonus: bonusRange,
    lifestealPct,
    healBonusPct,
    damageBonusPct,
    roundStartHeal,
    apOnKill,
    poisonMult,
    poisonDurationBonus,
    trapDamageMult,
    trapPushBonus,
    glyphDurationBonus,
    glyphEffectMult,
    vulnerableExtraPct,
    lockTaxReduction,
    collisionVulnerable,
  } = sumBlessingModifiers(blessings, setBonus);
  const rangeBonus = stats.range + bonusRange;

  return {
    id: hero.id,
    name: hero.name,
    team: 'player',
    level: hero.level,
    heroId: hero.id,
    classId: hero.classId,
    color: hero.color,
    accentColor: hero.accentColor,
    pos: { ...pos },
    hp:
      typeof startingHp === 'number'
        ? Math.max(1, Math.min(stats.maxHp, Math.round(startingHp)))
        : stats.maxHp,
    maxHp: stats.maxHp,
    shield: startShield,
    ap: stats.ap,
    maxAp: stats.ap,
    mp: stats.mp,
    maxMp: stats.mp,
    elem: { ...stats.elem },
    res: { ...stats.res },
    guile: stats.guile,
    tackle: stats.tackle ?? 0,
    flee: stats.flee ?? 0,
    critChance: stats.critChance ?? 5,
    critMult: stats.critMult ?? 1.5,
    facing: { x: 1, y: 0 },
    invisibleTurns: 0,
    arcaneCharge: 0,
    initiative: stats.initiative,
    rangeBonus,
    lifestealPct,
    healBonusPct,
    damageBonusPct,
    pushDamageMult,
    roundStartHeal,
    apOnKill,
    poisonMult,
    poisonDurationBonus,
    trapDamageMult,
    trapPushBonus,
    glyphDurationBonus,
    glyphEffectMult,
    vulnerableExtraPct,
    lockTaxReduction,
    collisionVulnerable,
    spellIds: [...hero.spellIds],
    spellRanks: { ...hero.spellRanks },
    cooldowns: {},
    castsThisTurn: {},
    buffs: [],
    statuses: [],
    alive: true,
  };
}


export interface DungeonRoomOptions {
  isElite?: boolean;
  isBoss?: boolean;
  heroHp?: Record<string, number>;
  roomName?: string;
  totalRooms?: number;
  dungeonId?: DungeonId;
  difficulty?: DifficultyId;
  archetype?: MapArchetype;
  excludeSilhouettes?: ArenaSilhouette[];
}

function resolveEnemyForcedKind(
  dungeonId: DungeonId,
  roomIndex: number,
  idx: number,
  isBossUnit: boolean,
  bossKind: EnemyKind,
): EnemyKind | undefined {
  if (isBossUnit) return bossKind;
  if (roomIndex === 0 && dungeonId === 'wooling_hollow' && idx === 0) return 'wooling';
  return undefined;
}

function computeAvgPartyLevel(party: Hero[]): number {
  if (party.length === 0) return 1;
  return Math.max(1, Math.round(party.reduce((s, h) => s + h.level, 0) / party.length));
}

function resolveRoomName(
  opts: DungeonRoomOptions | undefined,
  dungeon: (typeof DUNGEONS)[DungeonId],
  roomIndex: number,
  isBossRoom: boolean,
): string {
  if (opts?.roomName) return opts.roomName;
  return isBossRoom ? dungeon.bossTitle : dungeon.skirmishNames[roomIndex % dungeon.skirmishNames.length];
}

export function generateDungeonRoom(
  roomIndex: number,
  party: Hero[],
  blessings: Blessing[],
  opts?: DungeonRoomOptions,
): CombatState {
  const dungeonId: DungeonId = opts?.dungeonId ?? 'wooling_hollow';
  const difficulty: DifficultyId = opts?.difficulty ?? 'normal';
  const dungeon = DUNGEONS[dungeonId];
  const biome = BIOMES[dungeonId];
  const diff = DIFFICULTIES[difficulty];
  const isBossRoom = opts?.isBoss ?? roomIndex === TOTAL_DUNGEON_ROOMS - 1;
  const isElite = Boolean(opts?.isElite && !isBossRoom);
  const avgPartyLevel = computeAvgPartyLevel(party);

  const baseCount = isBossRoom ? 3 : Math.min(5, 3 + Math.min(roomIndex, 2));
  const enemyCount = !isBossRoom && roomIndex >= 1 ? baseCount + diff.extraEnemies : baseCount;
  const roomArchetypes = rollRoomArchetypes(dungeonId, roomIndex, enemyCount, isBossRoom);

  const archetype: MapArchetype =
    opts?.archetype ??
    selectArenaSilhouette(roomArchetypes, dungeonId, isBossRoom, Math.random, opts?.excludeSilhouettes);
  const arena = generateTacticalArena(archetype, dungeonId, isBossRoom);

  const heroSpawns = arena.prepTiles.slice(0, 4);
  const heroUnits = party.map((h, idx) =>
    createHeroUnit(h, heroSpawns[idx % heroSpawns.length], blessings, opts?.heroHp?.[h.id]),
  );

  const actualCount = Math.min(roomArchetypes.length, arena.enemySpots.length);
  const enemyUnits = roomArchetypes.slice(0, actualCount).map((archId, idx) => {
    const isBossUnit = isBossRoom && idx === 0;
    return generateProceduralMonster({
      biomeId: dungeonId,
      archetypeId: archId,
      partyLevel: avgPartyLevel,
      difficulty,
      index: idx,
      pos: arena.enemySpots[idx],
      isElite: isElite && idx === 0,
      isBoss: isBossUnit,
      forcedEnemyKind: resolveEnemyForcedKind(dungeonId, roomIndex, idx, isBossUnit, dungeon.bossKind),
    });
  });

  return {
    roomIndex,
    totalRooms: opts?.totalRooms ?? TOTAL_DUNGEON_ROOMS,
    roomName: resolveRoomName(opts, dungeon, roomIndex, isBossRoom),
    isBossRoom,
    isElite,
    dungeonId,
    difficulty,
    archetype: arena.archetype,
    biomeHazardKind: biome.hazardKind,
    pendingExplosions: [],
    width: arena.width,
    height: arena.height,
    tiles: arena.tiles,
    prepTiles: arena.prepTiles,
    units: [...heroUnits, ...enemyUnits],
    turnOrder: [],
    activeIndex: 0,
    round: 0,
    phase: 'prep',
    defeatedEnemies: [],
    zones: [],
    logGroups: [],
  };
}

export function rollBlessingChoices(ownedBlessingIds: string[]): Blessing[] {
  const pool = BLESSINGS.filter((b) => !ownedBlessingIds.includes(b.id));
  const source = pool.length >= 3 ? pool : BLESSINGS;
  const unownedSynergies = source.filter((b) => b.synergy && !ownedBlessingIds.includes(b.id));
  if (unownedSynergies.length > 0) {
    const guaranteed = unownedSynergies[Math.floor(Math.random() * unownedSynergies.length)];
    const rest = source
      .filter((b) => b.id !== guaranteed.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);
    return [guaranteed, ...rest].sort(() => Math.random() - 0.5);
  }
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3);
}

export interface RoomRewards {
  gold: number;
  xp: number;
  loot: GearItem | null;
  materials: Partial<Record<MaterialId, number>>;
}

export function calcRoomRewards(state: CombatState): RoomRewards {
  const enemies = state.units.filter((u) => u.team === 'enemy');
  const goldMult = state.isElite ? 1.4 : 1;
  const gold = Math.round(enemies.reduce((s, e) => s + (e.goldReward ?? 10), 0) * goldMult);
  const xp = enemies.reduce((s, e) => s + (e.xpReward ?? 20), 0);
  const guaranteedRare = state.isBossRoom || Boolean(state.isElite);
  const dropChance = guaranteedRare ? 1.0 : 0.65;
  const loot =
    Math.random() < dropChance
      ? rollLootItem(state.roomIndex, guaranteedRare, state.difficulty ?? 'normal')
      : null;
  const defeated =
    state.defeatedEnemies.length > 0
      ? state.defeatedEnemies
      : enemies.map((e) => e.enemyKind).filter((k): k is EnemyKind => Boolean(k));
  const materials = rollMaterialDrops(
    defeated,
    Boolean(state.isElite),
    state.isBossRoom,
    state.dungeonId,
  );
  return { gold, xp, loot, materials };
}

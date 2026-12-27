import { BLESSINGS } from '../data/blessings.ts';
import { DIFFICULTIES, DUNGEONS } from '../data/dungeons.ts';
import { ENEMIES } from '../data/enemies.ts';
import { rollLootItem } from '../data/items.ts';
import {
  type Blessing,
  type CombatState,
  type CombatUnit,
  type DifficultyId,
  type DungeonId,
  ELEMENT_ORDER,
  type ElementStats,
  type EnemyKind,
  type GearItem,
  type GridPos,
  type GuileTier,
  type Hero,
  type MapArchetype,
  type MaterialId,
  zeroElementStats,
} from '../types.ts';
import { calcScaledShield } from './combat.ts';
import { generateTacticalArena } from './mapGen.ts';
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

function createHeroUnit(
  hero: Hero,
  pos: GridPos,
  blessings: Blessing[],
  startingHp?: number,
): CombatUnit {
  const stats = getEffectiveStats(hero, blessings);
  const setBonus = getActiveSetBonuses(hero);
  let startShield = setBonus.startShield;
  let pushDamageMult = 1;
  let rangeBonus = stats.range;
  let lifestealPct = 0;
  let healBonusPct = setBonus.healBonusPct;
  let damageBonusPct = setBonus.damageBonusPct;
  let roundStartHeal = 0;
  let apOnKill = 0;
  let poisonMult = 0;
  let poisonDurationBonus = 0;
  let trapDamageMult = 0;
  let trapPushBonus = 0;
  let glyphDurationBonus = 0;
  let glyphEffectMult = 0;
  let vulnerableExtraPct = 0;
  let lockTaxReduction = 0;
  let collisionVulnerable = false;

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
    if (m.poisonMult) poisonMult += m.poisonMult;
    if (m.poisonDurationBonus) poisonDurationBonus += m.poisonDurationBonus;
    if (m.trapDamageMult) trapDamageMult += m.trapDamageMult;
    if (m.trapPushBonus) trapPushBonus += m.trapPushBonus;
    if (m.glyphDurationBonus) glyphDurationBonus += m.glyphDurationBonus;
    if (m.glyphEffectMult) glyphEffectMult += m.glyphEffectMult;
    if (m.vulnerableExtraPct) vulnerableExtraPct += m.vulnerableExtraPct;
    if (m.lockTaxReduction) lockTaxReduction += m.lockTaxReduction;
    if (m.collisionVulnerable) collisionVulnerable = true;
  }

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

function createEnemyUnit(
  kind: EnemyKind,
  index: number,
  roomIndex: number,
  pos: GridPos,
  isElite = false,
  difficulty: DifficultyId = 'normal',
  avgPartyLevel = 1,
): CombatUnit {
  const tpl = ENEMIES[kind];
  const diff = DIFFICULTIES[difficulty];

  // Explicit enemy level with Dofus-style grade variance
  const diffLevelOffset = difficulty === 'nightmare' ? 2 : difficulty === 'heroic' ? 1 : 0;
  const diffResBonus = difficulty === 'nightmare' ? 12 : difficulty === 'heroic' ? 5 : 0;
  const baseLevel = Math.max(
    1,
    Math.round(avgPartyLevel) + Math.floor(roomIndex * 0.75) + diffLevelOffset,
  );
  const gradeOffset = tpl.isBoss
    ? 1 + Math.floor(Math.random() * 2) // Boss: +1 to +2
    : Math.floor(Math.random() * 4) - 1; // Mob/Elite: -1 to +2
  const enemyLevel = Math.max(1, baseLevel + gradeOffset);

  const hpScale = (1 + (enemyLevel - 1) * 0.16) * diff.hpMult * (isElite ? 1.25 : 1);
  const bonusAp = tpl.isBoss || isElite ? diff.eliteBossBonusAp : 0;
  const maxHp = Math.round(tpl.baseStats.maxHp * hpScale);

  const elemPct = Math.round(
    (tpl.baseElemPct + (enemyLevel - 1) * 8 * diff.powerMult) * (isElite ? 1.15 : 1),
  );
  const elem: ElementStats = zeroElementStats();
  const res: ElementStats = zeroElementStats();
  for (const el of ELEMENT_ORDER) {
    elem[el] = elemPct;
    res[el] = rollEnemyRes(tpl.baseRes[el], enemyLevel, Boolean(tpl.isBoss), diffResBonus);
  }

  const baseShield = tpl.isBoss ? 25 : isElite ? 15 : 0;

  return {
    id: `enemy_${kind}_${index}`,
    name: isElite && !tpl.isBoss ? `Elite ${tpl.name}` : tpl.name,
    team: 'enemy',
    level: enemyLevel,
    grade: gradeOffset,
    enemyKind: kind,
    isBoss: tpl.isBoss,
    bossPhase: tpl.isBoss ? 1 : undefined,
    color: tpl.color,
    accentColor: tpl.accentColor,
    pos: { ...pos },
    hp: maxHp,
    maxHp,
    shield: baseShield > 0 ? calcScaledShield(baseShield, enemyLevel) : 0,
    ap: tpl.baseStats.ap + bonusAp,
    maxAp: tpl.baseStats.ap + bonusAp,
    mp: tpl.baseStats.mp,
    maxMp: tpl.baseStats.mp,
    elem,
    res,
    guile: calcEnemyGuile(tpl.baseStats.guile, tpl.guileTier, enemyLevel),
    critChance: 5,
    critMult: 1.5,
    facing: { x: -1, y: 0 },
    invisibleTurns: 0,
    arcaneCharge: 0,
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
    statuses: [],
    alive: true,
    xpReward: Math.round(tpl.xpReward * (1 + (enemyLevel - 1) * 0.1) * diff.rewardMult),
    goldReward: Math.round(tpl.goldReward * (1 + (enemyLevel - 1) * 0.1) * diff.rewardMult),
    preferredRange: tpl.preferredRange,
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
  const diff = DIFFICULTIES[difficulty];
  const isBossRoom = opts?.isBoss ?? roomIndex === TOTAL_DUNGEON_ROOMS - 1;
  const isElite = Boolean(opts?.isElite && !isBossRoom);
  const archetype: MapArchetype =
    opts?.archetype ?? dungeon.archetypes[Math.floor(Math.random() * dungeon.archetypes.length)];

  const arena = generateTacticalArena(archetype, dungeonId, isBossRoom);
  const avgPartyLevel =
    party.length > 0 ? party.reduce((s, h) => s + h.level, 0) / party.length : 1;

  const poolIdx = isBossRoom ? 4 : Math.min(roomIndex, 3);
  const enemyKinds: EnemyKind[] = [...dungeon.roomPools[poolIdx]];
  if (!isBossRoom && roomIndex >= 1 && diff.extraEnemies > 0) {
    const candidates = dungeon.roomPools[Math.min(roomIndex, 3)].filter((k) => k !== dungeon.bossKind);
    for (let i = 0; i < diff.extraEnemies; i++) {
      if (enemyKinds.length < arena.enemySpots.length) {
        enemyKinds.push(candidates[i % candidates.length]);
      }
    }
  }

  const heroSpawns = [arena.prepTiles[0], arena.prepTiles[1], arena.prepTiles[2], arena.prepTiles[3]];
  const heroUnits = party.map((h, idx) =>
    createHeroUnit(h, heroSpawns[idx % heroSpawns.length], blessings, opts?.heroHp?.[h.id]),
  );
  const enemyUnits = enemyKinds.map((kind, idx) =>
    createEnemyUnit(kind, idx, roomIndex, arena.enemySpots[idx], isElite, difficulty, avgPartyLevel),
  );

  return {
    roomIndex,
    totalRooms: opts?.totalRooms ?? TOTAL_DUNGEON_ROOMS,
    roomName:
      opts?.roomName ??
      (isBossRoom ? dungeon.bossTitle : dungeon.skirmishNames[roomIndex % dungeon.skirmishNames.length]),
    isBossRoom,
    isElite,
    dungeonId,
    difficulty,
    archetype: arena.archetype,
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
  const loot = Math.random() < dropChance ? rollLootItem(state.roomIndex, guaranteedRare) : null;
  const defeated =
    state.defeatedEnemies.length > 0
      ? state.defeatedEnemies
      : enemies.map((e) => e.enemyKind).filter((k): k is EnemyKind => Boolean(k));
  const materials = rollMaterialDrops(defeated, Boolean(state.isElite), state.isBossRoom);
  return { gold, xp, loot, materials };
}

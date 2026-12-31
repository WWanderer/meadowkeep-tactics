import { ARCHETYPE_ORDER, MONSTER_ARCHETYPES } from '../data/archetypes.ts';
import { BIOMES } from '../data/biomes.ts';
import {
  createBossMechanicState,
  rollBossMechanic,
  shouldActivateBossMechanic,
} from '../data/bossMechanics.ts';
import { DIFFICULTIES, DUNGEONS } from '../data/dungeons.ts';
import { rollEliteModifiers } from '../data/eliteModifiers.ts';
import { SPELLS } from '../data/spells.ts';
import {
  type BossMechanicId,
  type CombatUnit,
  type DifficultyId,
  type DungeonId,
  ELEMENT_ORDER,
  type ElementId,
  ELEMENTS,
  type ElementStats,
  type EnemyKind,
  type GridPos,
  type MonsterArchetypeId,
  type Spell,
  zeroElementStats,
} from '../types.ts';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function pickWeightedArchetype(
  weights: Record<MonsterArchetypeId, number>,
  rng: () => number,
): MonsterArchetypeId {
  const total = ARCHETYPE_ORDER.reduce((s, id) => s + Math.max(0, weights[id] ?? 0), 0);
  if (total <= 0) return 'bruiser';
  let r = rng() * total;
  for (const id of ARCHETYPE_ORDER) {
    r -= Math.max(0, weights[id] ?? 0);
    if (r <= 0) return id;
  }
  return ARCHETYPE_ORDER[0];
}

function archetypeToEnemyKind(
  biomeId: DungeonId,
  archetypeId: MonsterArchetypeId,
  isBoss: boolean,
): EnemyKind {
  if (isBoss) return DUNGEONS[biomeId].bossKind;
  if (biomeId === 'bramble_bog') {
    if (archetypeId === 'bruiser' || archetypeId === 'locker') return 'mire_brute';
    if (archetypeId === 'sniper' || archetypeId === 'skirmisher') return 'acid_spitter';
    if (archetypeId === 'hexer' || archetypeId === 'summoner') return 'spore_weaver';
    return 'slime';
  }
  if (archetypeId === 'bruiser') return 'wooling';
  if (archetypeId === 'locker') return 'mire_brute';
  if (archetypeId === 'skirmisher' || archetypeId === 'assassin') return 'goblin';
  if (archetypeId === 'sniper') return 'slime';
  return 'shaman';
}

function reskinSpellElement(spellId: string, element: ElementId): Spell | undefined {
  const base = SPELLS[spellId];
  if (!base) return undefined;
  const color = ELEMENTS[element].color;
  const effects = base.effects.map((eff) => {
    if (eff.kind === 'damage') return { ...eff, element };
    if (eff.kind === 'charge') return { ...eff, element };
    if (eff.kind === 'heal') return { ...eff, element };
    if (eff.kind === 'status' && eff.status === 'poison') return { ...eff, element };
    if (eff.kind === 'place_zone') {
      return {
        ...eff,
        color,
        effects: eff.effects.map((ze) => {
          if (ze.kind === 'damage') return { ...ze, element };
          if (ze.kind === 'heal') return { ...ze, element };
          if (ze.kind === 'status' && ze.status === 'poison') return { ...ze, element };
          return ze;
        }),
      };
    }
    return eff;
  });
  return {
    ...base,
    element,
    color,
    effects,
  };
}

export interface ProceduralMonsterOptions {
  biomeId: DungeonId;
  archetypeId: MonsterArchetypeId;
  partyLevel: number;
  difficulty: DifficultyId;
  index: number;
  pos: GridPos;
  isElite?: boolean;
  isBoss?: boolean;
  forcedEnemyKind?: EnemyKind;
  forcedBossMechanic?: BossMechanicId;
  rng?: () => number;
}

function computeMonsterElements(
  biome: (typeof BIOMES)[DungeonId],
  element: ElementId,
  elemPct: number,
  eliteModifiers: ReturnType<typeof rollEliteModifiers>,
  lvlScaleRes: number,
  isBoss: boolean,
): { elem: ElementStats; res: ElementStats } {
  const elem: ElementStats = zeroElementStats();
  const res: ElementStats = zeroElementStats();
  const hasJuggernaut = eliteModifiers.includes('juggernaut');
  const hasPrismatic = eliteModifiers.includes('elemental_ward');
  const baseRes = isBoss ? 5 : 0;

  for (const el of ELEMENT_ORDER) {
    elem[el] = elemPct;
    let mod = 0;
    if (biome.dominantElements.includes(el)) mod += 20;
    if (el === biome.weakElement) mod -= 20;
    if (biome.biomeTraitId === 'tempered' && (el === 'fire' || el === 'earth')) mod += 15;
    if (hasJuggernaut) mod += 15;
    if (hasPrismatic) mod += el === element ? 35 : el === biome.weakElement ? -20 : 0;
    res[el] = clamp(baseRes + mod + lvlScaleRes, -35, 60);
  }
  return { elem, res };
}

function buildMonsterSpellKit(
  opts: ProceduralMonsterOptions,
  arch: (typeof MONSTER_ARCHETYPES)[MonsterArchetypeId],
  element: ElementId,
  isBoss: boolean,
  rng: () => number,
): { spellIds: string[]; customSpells: Record<string, Spell> } {
  const pool = [...arch.modularSpellPool];
  const rolledIds: string[] = [arch.signatureSpellId];
  const extraCount = isBoss ? 2 : 1 + (rng() < 0.5 ? 1 : 0);
  for (let i = 0; i < extraCount && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    rolledIds.push(pool.splice(idx, 1)[0]);
  }
  const customSpells: Record<string, Spell> = {};
  const spellIds: string[] = [];
  if (isBoss && opts.biomeId === 'wooling_hollow') {
    spellIds.push('enemy_boss_stomp', 'enemy_boss_decree');
  } else if (isBoss && opts.biomeId === 'bramble_bog') {
    spellIds.push('enemy_matriarch_lash', 'enemy_acid_lob', 'enemy_bog_mend');
  }
  for (const sid of rolledIds) {
    if (spellIds.includes(sid)) continue;
    const reskinned = reskinSpellElement(sid, element);
    if (reskinned) {
      customSpells[sid] = reskinned;
      spellIds.push(sid);
    }
  }
  return { spellIds, customSpells };
}

function computeMonsterApMpInit(
  arch: (typeof MONSTER_ARCHETYPES)[MonsterArchetypeId],
  diff: (typeof DIFFICULTIES)[DifficultyId],
  partyLevel: number,
  index: number,
  isBoss: boolean,
  isElite: boolean,
  hasHasted: boolean,
): { ap: number; mp: number; initiative: number } {
  const ap =
    arch.baseAp +
    (isBoss || isElite ? diff.eliteBossBonusAp : 0) +
    (partyLevel >= 12 ? 1 : 0) +
    (isBoss ? 1 : 0) +
    (hasHasted ? 1 : 0);
  const mp = arch.baseMp + (partyLevel >= 10 && arch.mobile ? 1 : 0) + (hasHasted ? 1 : 0);
  const initiative =
    arch.baseInitiative + (index % 3) * 2 + (isBoss ? 18 : 0) + (hasHasted ? 20 : 0);
  return { ap, mp, initiative };
}

function formatMonsterName(
  biome: (typeof BIOMES)[DungeonId],
  archetypeId: MonsterArchetypeId,
  isBoss: boolean,
  isElite: boolean,
  rng: () => number,
): string {
  if (isBoss) return biome.bossNames[Math.floor(rng() * biome.bossNames.length)];
  const prefix = biome.namePrefixes[Math.floor(rng() * biome.namePrefixes.length)];
  const roots = biome.nameRoots[archetypeId];
  const root = roots[Math.floor(rng() * roots.length)];
  return isElite ? `Elite ${prefix} ${root}` : `${prefix} ${root}`;
}

function computeMonsterScalars(
  partyLevel: number,
  isBoss: boolean,
  isElite: boolean,
) {
  const lvlScaleHp = 1 + (partyLevel - 1) * 0.14;
  const lvlScalePow = 1 + (partyLevel - 1) * 0.08;
  const lvlScaleRes = Math.min(25, Math.floor((partyLevel - 1) * 1.5));
  const roleHpMult = isBoss ? 3.2 : isElite ? 1.45 : 1;
  const rolePowMult = isBoss ? 1.25 : isElite ? 1.15 : 1;
  const roleRewardMult = isBoss ? 4 : isElite ? 1.6 : 1;
  const roleGoldMult = isBoss ? 4.5 : isElite ? 1.6 : 1;
  return { lvlScaleHp, lvlScalePow, lvlScaleRes, roleHpMult, rolePowMult, roleRewardMult, roleGoldMult };
}

function computeMonsterTacticalStats(
  arch: (typeof MONSTER_ARCHETYPES)[MonsterArchetypeId],
  partyLevel: number,
  isBoss: boolean,
  isElite: boolean,
  lvlScaleHp: number,
) {
  const guileGrowth = arch.guileTier === 'specialist' ? 2.5 : arch.guileTier === 'boss' ? 1.2 : 0.5;
  const guile = Math.round((isBoss ? 14 : arch.baseGuile) + (partyLevel - 1) * guileGrowth);
  const tackle = Math.round((isBoss ? 22 : (arch.baseTackle ?? 8)) + (partyLevel - 1) * (arch.heavyLocker || isBoss ? 1.2 : 0.6));
  const flee = Math.round((isBoss ? 12 : (arch.baseFlee ?? 8)) + (partyLevel - 1) * (arch.mobile ? 1.2 : 0.6));
  const shield = isBoss ? Math.round(25 * lvlScaleHp) : isElite ? Math.round(15 * lvlScaleHp) : 0;
  return { guile, tackle, flee, shield };
}

export function generateProceduralMonster(opts: ProceduralMonsterOptions): CombatUnit {
  const rng = opts.rng ?? Math.random;
  const biome = BIOMES[opts.biomeId];
  const arch = MONSTER_ARCHETYPES[opts.archetypeId];
  const diff = DIFFICULTIES[opts.difficulty];
  const partyLevel = Math.max(1, Math.round(opts.partyLevel));
  const isBoss = Boolean(opts.isBoss);
  const isElite = Boolean(opts.isElite && !isBoss);

  const element: ElementId = biome.dominantElements[rng() < 0.55 ? 0 : 1];
  const eliteModifiers = isElite ? rollEliteModifiers(opts.difficulty, partyLevel, rng) : [];
  const sc = computeMonsterScalars(partyLevel, isBoss, isElite);

  const maxHp = Math.round(arch.baseHp * sc.lvlScaleHp * diff.hpMult * sc.roleHpMult);
  const elemPct = Math.round(
    (arch.baseElemPct * sc.lvlScalePow + (partyLevel - 1) * 8) * diff.powerMult * sc.rolePowMult,
  );
  const { elem, res } = computeMonsterElements(biome, element, elemPct, eliteModifiers, sc.lvlScaleRes, isBoss);
  const { ap, mp, initiative } = computeMonsterApMpInit(
    arch, diff, partyLevel, opts.index, isBoss, isElite, eliteModifiers.includes('hasted'),
  );
  const xpReward = Math.round(arch.baseXp * (1 + (partyLevel - 1) * 0.18) * diff.rewardMult * sc.roleRewardMult);
  const goldReward = Math.round(arch.baseGold * (1 + (partyLevel - 1) * 0.15) * diff.rewardMult * sc.roleGoldMult);
  const { spellIds, customSpells } = buildMonsterSpellKit(opts, arch, element, isBoss, rng);
  const name = formatMonsterName(biome, opts.archetypeId, isBoss, isElite, rng);
  const enemyKind = opts.forcedEnemyKind ?? archetypeToEnemyKind(opts.biomeId, opts.archetypeId, isBoss);
  const wantsMechanic = isBoss && Boolean(opts.forcedBossMechanic || shouldActivateBossMechanic(opts.difficulty, partyLevel));
  const bossMechanic = wantsMechanic
    ? createBossMechanicState(opts.forcedBossMechanic ?? rollBossMechanic(opts.biomeId, rng), opts.difficulty)
    : undefined;
  const { guile, tackle, flee, shield } = computeMonsterTacticalStats(arch, partyLevel, isBoss, isElite, sc.lvlScaleHp);

  return {
    id: `enemy_${opts.archetypeId}_${opts.index}`,
    name,
    team: 'enemy',
    level: partyLevel,
    grade: 0,
    enemyKind,
    biomeId: opts.biomeId,
    archetypeId: opts.archetypeId,
    element,
    biomeTraitId: biome.biomeTraitId,
    isBoss,
    bossPhase: isBoss ? 1 : undefined,
    isElite,
    eliteModifiers: eliteModifiers.length > 0 ? eliteModifiers : undefined,
    bossMechanic,
    heavyLocker: arch.heavyLocker,
    color: isBoss ? biome.palette.accent : biome.palette.floorA,
    accentColor: ELEMENTS[element].color,
    pos: { ...opts.pos },
    hp: maxHp,
    maxHp,
    shield,
    ap,
    maxAp: ap,
    mp,
    maxMp: mp,
    elem,
    res,
    guile,
    tackle,
    flee,
    bestElement: element,
    initiative,
    rangeBonus: 0,
    lifestealPct: 0,
    healBonusPct: 0,
    damageBonusPct: 0,
    pushDamageMult: 1,
    roundStartHeal: 0,
    apOnKill: 0,
    spellIds,
    customSpells,
    cooldowns: {},
    castsThisTurn: {},
    buffs: [],
    statuses: [],
    alive: true,
    xpReward,
    goldReward,
    preferredRange: arch.role,
  };
}

export function rollRoomArchetypes(
  biomeId: DungeonId,
  roomIndex: number,
  count: number,
  isBossRoom: boolean,
  rng: () => number = Math.random,
): MonsterArchetypeId[] {
  const weights = BIOMES[biomeId].archetypeWeights;
  const list: MonsterArchetypeId[] = [];
  if (isBossRoom) {
    list.push('bruiser');
    for (let i = 1; i < count; i++) {
      list.push(pickWeightedArchetype(weights, rng));
    }
    return list;
  }
  if (roomIndex === 0 && biomeId === 'wooling_hollow') {
    list.push('bruiser');
  }
  while (list.length < count) {
    list.push(pickWeightedArchetype(weights, rng));
  }
  return list;
}

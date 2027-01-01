import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLASS_ELEMENTS, createAllHeroes } from '../src/data/classes.ts';
import { SPELLS } from '../src/data/spells.ts';
import {
  addShieldToUnit,
  applyDamageToUnit,
  castSpell,
  cleanseNegativeStatus,
  endTurn,
  getAuraDamageDealtMult,
  getAuraDamageTakenMult,
  getBerserkerPassive,
  getEffectiveDamageBonusPct,
  getEffectiveRes,
  PLAYER_RES_CAP,
  previewSpellEffect,
  startCombat,
} from '../src/engine/combat.ts';
import { generateDungeonRoom } from '../src/engine/dungeon.ts';
import { type CombatEvent, type CombatState, type CombatUnit, type TileType, zeroElementStats } from '../src/types.ts';

function makeFlatArena(state: CombatState, w = 12, h = 12): void {
  const tiles: TileType[][] = Array.from({ length: h }, () =>
    Array.from({ length: w }, () => 'floor'),
  );
  state.tiles = tiles;
  state.width = w;
  state.height = h;
  state.zones = [];
  state.biomeHazardKind = undefined;
}

function setupBerserkerCombat(extraEnemies = 1, includeAlly = false): {
  state: CombatState;
  caster: CombatUnit;
  enemies: CombatUnit[];
  ally?: CombatUnit;
} {
  const heroes = createAllHeroes();
  const bram = heroes.find((h) => h.classId === 'berserker')!;
  bram.level = 20;
  bram.baseStats.elem = zeroElementStats();
  bram.baseStats.res = zeroElementStats();
  const party = includeAlly ? [bram, heroes.find((h) => h.classId === 'paladin')!] : [bram];
  const state = generateDungeonRoom(0, party, []);
  makeFlatArena(state);

  const caster = state.units.find((u) => u.classId === 'berserker')!;
  const ally = includeAlly ? state.units.find((u) => u.classId === 'paladin') : undefined;
  const enemies = state.units.filter((u) => u.team === 'enemy');

  // Ensure enough enemy units exist for multi-target tests
  while (enemies.length < extraEnemies) {
    const clone: CombatUnit = {
      ...enemies[0],
      id: `extra_enemy_${enemies.length}`,
      name: `Dummy ${enemies.length}`,
      res: zeroElementStats(),
      elem: zeroElementStats(),
      buffs: [],
      statuses: [],
      shield: 0,
      shieldTimers: undefined,
    };
    state.units.push(clone);
    enemies.push(clone);
  }

  for (const u of state.units) {
    u.alive = false;
    u.res = zeroElementStats();
    u.elem = zeroElementStats();
    u.buffs = [];
    u.statuses = [];
    u.shield = 0;
    u.shieldTimers = undefined;
    u.eliteModifiers = undefined;
    u.activeAura = undefined;
    u.critChance = 0;
  }

  caster.alive = true;
  caster.pos = { x: 4, y: 4 };
  caster.maxHp = 200;
  caster.hp = 200;
  caster.facing = { x: 1, y: 0 };

  if (ally) {
    ally.alive = true;
    ally.pos = { x: 5, y: 4 };
    ally.maxHp = 200;
    ally.hp = 200;
  }

  const keptEnemies = enemies.slice(0, extraEnemies);
  keptEnemies.forEach((e, idx) => {
    e.alive = true;
    e.pos = { x: 6 + idx, y: 4 };
    e.maxHp = 500;
    e.hp = 500;
    e.facing = { x: -1, y: 0 };
  });

  startCombat(state);
  state.activeIndex = state.turnOrder.indexOf(caster.id);
  caster.ap = 20;
  caster.mp = 6;
  caster.cooldowns = {};
  caster.castsThisTurn = {};
  caster.castsPerTargetThisTurn = {};

  return { state, caster, enemies: keptEnemies, ally };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Berserker rework', () => {
  it('defines 20 fixed-range spells and Fire/Earth/Wind elements', () => {
    expect(CLASS_ELEMENTS.berserker).toEqual(['fire', 'earth', 'wind']);
    const bram = createAllHeroes().find((h) => h.classId === 'berserker')!;
    expect(bram.spellIds).toHaveLength(20);
    for (const id of bram.spellIds) {
      expect(SPELLS[id], `missing spell ${id}`).toBeDefined();
      expect(SPELLS[id].rangeModifiable, `${id} should have fixed range`).toBe(false);
    }
  });

  it('applies passive as true multiplicative +/-33% final damage at 25% HP outside PLAYER_RES_CAP', () => {
    const { state, caster } = setupBerserkerCombat(1);
    caster.hp = 50; // 25% of 200
    caster.res.fire = PLAYER_RES_CAP;

    expect(getBerserkerPassive(caster)).toEqual({ dmgBonusPct: 0.33, dmgReductionPct: 0.33 });
    expect(getEffectiveDamageBonusPct(caster)).toBe(0);
    expect(getEffectiveRes(caster, 'fire')).toBe(PLAYER_RES_CAP);
    expect(getAuraDamageDealtMult(state, caster)).toBeCloseTo(1.33, 4);
    expect(getAuraDamageTakenMult(state, caster)).toBeCloseTo(0.67, 4);
  });

  it('clamps self-damage at 25% max HP, costs 0 at or below 25%, and bypasses shields', () => {
    const { state, caster, enemies } = setupBerserkerCombat(1);
    caster.maxHp = 200;
    caster.hp = 56; // 28% HP
    addShieldToUnit(caster, 100, 2, 'test', 'Test Shield');
    enemies[0].pos = { x: 6, y: 4 };

    // Infernal Pyre has 10% self-damage (20 HP raw), should clamp to 50 HP (25%) and ignore shield
    const r1 = castSpell(state, caster.id, 'berserker_infernal_pyre', { x: 6, y: 4 });
    expect(r1.ok).toBe(true);
    expect(caster.hp).toBe(50);
    expect(caster.shield).toBe(100);

    // Second cast at 25% HP costs 0 self-damage
    const r2 = castSpell(state, caster.id, 'berserker_infernal_pyre', { x: 6, y: 4 });
    expect(r2.ok).toBe(true);
    expect(caster.hp).toBe(50);
  });

  it('Crimson Nova lifesteals 50% and steals 20% all_elem per enemy hit with override semantics', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { state, caster, enemies } = setupBerserkerCombat(2);
    caster.hp = 100;
    enemies[0].pos = { x: 5, y: 4 };
    enemies[1].pos = { x: 6, y: 4 };

    const r1 = castSpell(state, caster.id, 'berserker_crimson_nova', { x: 5, y: 4 });
    expect(r1.ok).toBe(true);
    expect(caster.hp).toBeGreaterThan(100);
    const selfSteal = caster.buffs.filter((b) => b.sourceId === 'berserker_crimson_nova');
    expect(selfSteal).toHaveLength(1);
    expect(selfSteal[0].amount).toBe(40);
    expect(enemies[0].buffs.some((b) => b.stat === 'all_elem' && b.amount === -20)).toBe(true);
    expect(enemies[1].buffs.some((b) => b.stat === 'all_elem' && b.amount === -20)).toBe(true);

    // Next turn, hit only 1 enemy: should override previous +40% buff with +20%
    caster.castsThisTurn = {};
    enemies[1].pos = { x: 10, y: 10 };
    const r2 = castSpell(state, caster.id, 'berserker_crimson_nova', { x: 5, y: 4 });
    expect(r2.ok).toBe(true);
    const selfStealAfter = caster.buffs.filter((b) => b.sourceId === 'berserker_crimson_nova');
    expect(selfStealAfter).toHaveLength(1);
    expect(selfStealAfter[0].amount).toBe(20);
  });

  it('Mirror Flank teleports symmetrically, swaps if occupied, stays on wall block, and spares allies', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { state, caster, enemies, ally } = setupBerserkerCombat(2, true);

    // Empty landing tile: caster (4,4) across enemy (5,4) -> (6,4)
    caster.pos = { x: 4, y: 4 };
    enemies[0].pos = { x: 5, y: 4 };
    enemies[1].pos = { x: 9, y: 9 };
    ally!.pos = { x: 4, y: 5 };
    const r1 = castSpell(state, caster.id, 'berserker_mirror_flank', { x: 5, y: 4 });
    expect(r1.ok).toBe(true);
    expect(caster.pos).toEqual({ x: 6, y: 4 });
    expect(enemies[0].hp).toBeLessThan(500);

    // Occupied landing tile: caster (6,4) across enemy (5,4) -> (4,4) where enemy[1] sits
    enemies[1].pos = { x: 4, y: 4 };
    const r2 = castSpell(state, caster.id, 'berserker_mirror_flank', { x: 5, y: 4 });
    expect(r2.ok).toBe(true);
    expect(caster.pos).toEqual({ x: 4, y: 4 });
    expect(enemies[1].pos).toEqual({ x: 6, y: 4 });

    // Blocked wall landing tile: still damages enemy without moving
    caster.castsThisTurn = {};
    caster.pos = { x: 1, y: 1 };
    enemies[0].pos = { x: 2, y: 1 };
    state.tiles[1][3] = 'wall';
    const hpBefore = enemies[0].hp;
    const r3 = castSpell(state, caster.id, 'berserker_mirror_flank', { x: 2, y: 1 });
    expect(r3.ok).toBe(true);
    expect(caster.pos).toEqual({ x: 1, y: 1 });
    expect(enemies[0].hp).toBeLessThan(hpBefore);

    // Ally target: no damage, still flanks
    caster.castsThisTurn = {};
    caster.pos = { x: 4, y: 6 };
    ally!.pos = { x: 4, y: 5 };
    const allyHpBefore = ally!.hp;
    const r4 = castSpell(state, caster.id, 'berserker_mirror_flank', { x: 4, y: 5 });
    expect(r4.ok).toBe(true);
    expect(ally!.hp).toBe(allyHpBefore);
    expect(caster.pos).toEqual({ x: 4, y: 4 });
  });

  it('Vortex Leap jumps to empty tile and pushes ring1 without pushing self', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { state, caster, enemies } = setupBerserkerCombat(1);
    caster.pos = { x: 4, y: 4 };
    enemies[0].pos = { x: 6, y: 4 };

    // 1-tile jump to (5,4); caster starts on ring1 of (5,4) so excludeSelf must keep caster at (5,4)
    const r = castSpell(state, caster.id, 'berserker_vortex_leap', { x: 5, y: 4 });
    expect(r.ok).toBe(true);
    expect(caster.pos).toEqual({ x: 5, y: 4 });
    expect(enemies[0].pos).toEqual({ x: 7, y: 4 });
    expect(enemies[0].hp).toBeLessThan(500);
  });

  it('Ironclad Strike stacks all_res (max 3) and adds +5 base dmg per active stack for 2 turns', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { state, caster, enemies } = setupBerserkerCombat(1);
    caster.pos = { x: 4, y: 4 };
    enemies[0].pos = { x: 5, y: 4 };

    const castOnce = () => {
      const before = enemies[0].hp;
      const r = castSpell(state, caster.id, 'berserker_ironclad_strike', { x: 5, y: 4 });
      expect(r.ok).toBe(true);
      return before - enemies[0].hp;
    };

    const dmg1 = castOnce();
    const dmg2 = castOnce();
    expect(dmg1).toBe(20);
    expect(dmg2).toBe(25);
    expect(caster.buffs.filter((b) => b.sourceId === 'berserker_ironclad_strike')).toHaveLength(2);

    // 2 more casts next turn should cap at 3 stacks
    endTurn(state);
    state.activeIndex = state.turnOrder.indexOf(caster.id);
    caster.ap = 20;
    caster.castsThisTurn = {};
    const r3 = castSpell(state, caster.id, 'berserker_ironclad_strike', { x: 5, y: 4 });
    expect(r3.ok).toBe(true);
    const buffEv = r3.events.find((e) => e.type === 'buff' && e.unitId === caster.id);
    expect(buffEv?.type === 'buff' && buffEv.label).toBe('+4% All Res, +5 Base Dmg');
    const dmg4 = castOnce();
    expect(dmg4).toBe(35);
    expect(caster.buffs.filter((b) => b.sourceId === 'berserker_ironclad_strike')).toHaveLength(3);
    expect(getEffectiveRes(caster, 'fire')).toBe(12);
  });

  it('Tectonic Bastion scales 5% max HP shield per enemy hit and refreshes per source', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { state, caster, enemies } = setupBerserkerCombat(2);
    caster.maxHp = 200;
    caster.hp = 200;
    enemies[0].pos = { x: 10, y: 10 };
    enemies[1].pos = { x: 10, y: 11 };

    const emptyPrev = previewSpellEffect(state, caster, SPELLS.berserker_tectonic_bastion, { x: 4, y: 4 });
    expect(emptyPrev.find((p) => p.unitId === caster.id)?.label ?? '').not.toContain('🛡');
    castSpell(state, caster.id, 'berserker_tectonic_bastion', { x: 4, y: 4 });
    expect(caster.shield).toBe(0);

    // 2 enemies in circle2 -> 10% max HP (20 shield)
    enemies[0].pos = { x: 5, y: 4 };
    enemies[1].pos = { x: 4, y: 5 };
    const twoPrev = previewSpellEffect(state, caster, SPELLS.berserker_tectonic_bastion, { x: 4, y: 4 });
    expect(twoPrev.find((p) => p.unitId === caster.id)?.label).toContain('+20🛡');
    castSpell(state, caster.id, 'berserker_tectonic_bastion', { x: 4, y: 4 });
    expect(caster.shield).toBe(20);

    // Second cast hitting 1 enemy refreshes shield to 10 (does not stack to 30)
    caster.castsThisTurn = {};
    enemies[1].pos = { x: 10, y: 11 };
    castSpell(state, caster.id, 'berserker_tectonic_bastion', { x: 4, y: 4 });
    expect(caster.shield).toBe(10);
  });

  it('previews Blood Rage missing-HP crit, Crimson Nova multi-hit steal, and allows Infernal Pyre at range 0', () => {
    const { state, caster, enemies } = setupBerserkerCombat(3);
    caster.maxHp = 200;
    caster.hp = 50; // 25% HP -> Blood Rage preview should show +20% Crit
    const brPrev = previewSpellEffect(state, caster, SPELLS.berserker_blood_rage, caster.pos);
    expect(brPrev.find((p) => p.unitId === caster.id)?.label).toContain('+20% Crit');

    // Crimson Nova with 3 enemies in circle2 around (5,4)
    enemies[0].pos = { x: 5, y: 4 };
    enemies[1].pos = { x: 6, y: 4 };
    enemies[2].pos = { x: 5, y: 5 };
    const cnPrev = previewSpellEffect(state, caster, SPELLS.berserker_crimson_nova, { x: 5, y: 4 });
    expect(cnPrev.find((p) => p.unitId === caster.id)?.label).toContain('+60% All Elem');
    for (const enemy of enemies) {
      expect(cnPrev.find((p) => p.unitId === enemy.id)?.label).toContain('-20% All Elem');
    }

    // Infernal Pyre castable at range 0
    expect(SPELLS.berserker_infernal_pyre.minRange).toBe(0);
    expect(castSpell(state, caster.id, 'berserker_infernal_pyre', caster.pos).ok).toBe(true);
  });

  it('Coagulation grants 15% max HP shield + cleanse 1; Blood Rage snapshots missing HP crit', () => {
    const { state, caster } = setupBerserkerCombat(1);
    caster.maxHp = 200;
    caster.hp = 50; // 25% HP
    caster.statuses.push({ kind: 'poison', value: 10, turnsLeft: 2, element: 'earth' });

    const r1 = castSpell(state, caster.id, 'berserker_coagulation', { x: 4, y: 4 });
    expect(r1.ok).toBe(true);
    expect(caster.shield).toBe(30); // 15% of 200
    expect(caster.statuses).toHaveLength(0);

    const r2 = castSpell(state, caster.id, 'berserker_blood_rage', { x: 4, y: 4 });
    expect(r2.ok).toBe(true);
    const critBuff = caster.buffs.find((b) => b.stat === 'crit_chance');
    expect(critBuff?.amount).toBe(20); // 10 base + 10 missing HP bonus at 25% HP

    // Healing afterwards does not reduce snapshotted buff
    caster.hp = 200;
    expect(caster.buffs.find((b) => b.stat === 'crit_chance')?.amount).toBe(20);
  });

  it('Undying Grit clamps lethal attack and poison damage to 1 HP and resists cleanse', () => {
    const { state, caster } = setupBerserkerCombat(1);
    caster.hp = 10;

    const r = castSpell(state, caster.id, 'berserker_undying_grit', { x: 4, y: 4 });
    expect(r.ok).toBe(true);

    // Cleanse must not remove undying
    caster.statuses.push({ kind: 'poison', value: 50, turnsLeft: 2, element: 'dark' });
    cleanseNegativeStatus(caster, 2, state);
    expect(caster.statuses.some((s) => s.kind === 'undying')).toBe(true);

    const evs: CombatEvent[] = [];
    const hit1 = applyDamageToUnit(caster, 999, 'fire', evs, 'fire');
    expect(hit1.killed).toBe(false);
    expect(caster.hp).toBe(1);
    expect(caster.alive).toBe(true);

    const hit2 = applyDamageToUnit(caster, 50, 'poison', evs, 'dark');
    expect(hit2.killed).toBe(false);
    expect(caster.hp).toBe(1);
    expect(caster.alive).toBe(true);
  });
});

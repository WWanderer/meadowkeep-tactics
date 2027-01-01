import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAllHeroes } from '../src/data/classes.ts';
import {
  addShieldToUnit,
  appendEventsToLogGroups,
  castSpell,
  startCombat,
  triggerTrapAt,
} from '../src/engine/combat.ts';
import { generateDungeonRoom } from '../src/engine/dungeon.ts';
import { type CombatEvent, type CombatState, type CombatUnit, type TileType, zeroElementStats } from '../src/types.ts';
import { buildInspectEffectRows } from '../src/ui/hud.ts';

function makeFlatArena(state: CombatState, w = 10, h = 10): void {
  const tiles: TileType[][] = Array.from({ length: h }, () =>
    Array.from({ length: w }, () => 'floor'),
  );
  state.tiles = tiles;
  state.width = w;
  state.height = h;
  state.zones = [];
  state.biomeHazardKind = undefined;
}

function setupDeterministicDuel(classId: 'berserker' | 'paladin' | 'assassin' = 'berserker'): {
  state: CombatState;
  caster: CombatUnit;
  enemy: CombatUnit;
} {
  const heroes = createAllHeroes();
  const hero = heroes.find((h) => h.classId === classId)!;
  hero.level = 20;
  hero.baseStats.elem = zeroElementStats();
  hero.baseStats.res = zeroElementStats();
  const state = generateDungeonRoom(0, [hero], []);
  makeFlatArena(state);
  const caster = state.units.find((u) => u.team === 'player')!;
  const enemies = state.units.filter((u) => u.team === 'enemy');
  const enemy = enemies[0];
  for (const extra of enemies.slice(1)) {
    extra.alive = false;
    extra.pos = { x: 9, y: 9 };
  }
  caster.pos = { x: 3, y: 3 };
  caster.ap = 12;
  caster.maxAp = 12;
  caster.mp = 6;
  caster.hp = caster.maxHp;
  caster.shield = 0;
  caster.shieldTimers = [];
  caster.buffs = [];
  caster.statuses = [];
  caster.cooldowns = {};
  caster.castsThisTurn = {};
  caster.castsPerTargetThisTurn = {};
  caster.res = zeroElementStats();

  enemy.pos = { x: 4, y: 3 };
  enemy.hp = 500;
  enemy.maxHp = 500;
  enemy.shield = 0;
  enemy.shieldTimers = [];
  enemy.buffs = [];
  enemy.statuses = [];
  enemy.eliteModifiers = [];
  enemy.res = zeroElementStats();

  startCombat(state);
  state.turnOrder = [caster.id, enemy.id];
  state.activeIndex = 0;
  state.logGroups = [];
  return { state, caster, enemy };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Combat log castPreview', () => {
  it('records casterPos, targetPos, area, and spellId on spell cast', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { state, caster, enemy } = setupDeterministicDuel('berserker');

    castSpell(state, caster.id, 'berserker_ironclad_strike', enemy.pos);

    const castGroup = state.logGroups?.find((g) => g.headerKind === 'cast');
    expect(castGroup?.castPreview).toEqual({
      casterPos: { x: 3, y: 3 },
      targetPos: { x: 4, y: 3 },
      area: [{ x: 4, y: 3 }],
      color: '#b45309',
      spellId: 'berserker_ironclad_strike',
      kind: 'cast',
    });
  });

  it('records targetPos and affected area on zone trigger', () => {
    const { state, enemy } = setupDeterministicDuel('berserker');
    state.zones.push({
      id: 'trap_1',
      kind: 'trap',
      name: 'Test Trap',
      ownerId: 'p1',
      ownerTeam: 'player',
      color: '#ea580c',
      cells: [{ x: 4, y: 3 }],
      triggerAoe: 'cross1',
      turnsLeft: 3,
      effects: [{ kind: 'damage', amount: 10, element: 'fire' }],
    });
    const events: CombatEvent[] = [];
    triggerTrapAt(state, enemy, { x: 4, y: 3 }, events);
    appendEventsToLogGroups(state, events);

    const trigGroup = state.logGroups?.find((g) => g.headerKind === 'trigger');
    expect(trigGroup?.castPreview?.kind).toBe('trigger');
    expect(trigGroup?.castPreview?.targetPos).toEqual({ x: 4, y: 3 });
    expect(trigGroup?.castPreview?.area).toHaveLength(5);
  });
});

describe('Combat log durations', () => {
  it('appends (Nt) to timed shield, buff, and status lines without doubling or marking instant effects', () => {
    const { state, caster, enemy } = setupDeterministicDuel('berserker');
    appendEventsToLogGroups(state, [
      { type: 'shield', unitId: caster.id, amount: 40, pos: caster.pos, duration: 2 },
      { type: 'shield', unitId: caster.id, amount: 25, pos: caster.pos },
      { type: 'buff', unitId: caster.id, label: '+10% All Res', pos: caster.pos, duration: 2 },
      { type: 'buff', unitId: caster.id, label: 'Cleansed 1', pos: caster.pos },
      { type: 'buff', unitId: caster.id, label: 'Invisible (2t)', pos: caster.pos, duration: 2 },
      { type: 'status', unitId: enemy.id, label: 'Vulnerable +20%', color: '#ef4444', pos: enemy.pos, duration: 1 },
      { type: 'status', unitId: enemy.id, label: '-1 AP', color: '#d97706', pos: enemy.pos, drainResult: { stat: 'ap', removed: 1 } },
    ]);

    const lines = state.logGroups?.flatMap((g) => g.lines.map((l) => l.text)) ?? [];
    expect(lines.some((t) => t.endsWith('+40 Shield (2t)'))).toBe(true);
    expect(lines.some((t) => t.endsWith('+25 Shield'))).toBe(true);
    expect(lines.some((t) => t.endsWith('+10% All Res (2t)'))).toBe(true);
    expect(lines.some((t) => t.endsWith('Cleansed 1'))).toBe(true);
    expect(lines.some((t) => t.endsWith('Invisible (2t)'))).toBe(true);
    expect(lines.some((t) => t.includes('(2t) (2t)'))).toBe(false);
    expect(lines.some((t) => t.endsWith('Vulnerable +20% (1t)'))).toBe(true);
    expect(lines.some((t) => t.endsWith('-1 AP'))).toBe(true);
  });
});

describe('buildInspectEffectRows', () => {
  it('merges same-spell multi-stat buffs with same duration into one row with accurate stack count', () => {
    const { caster } = setupDeterministicDuel('berserker');
    caster.buffs = [
      { stat: 'all_res', amount: 4, turnsLeft: 2, sourceId: 's_multi', sourceSpellId: 'berserker_ironclad_strike', sourceKind: 'spell' },
      { stat: 'all_elem', amount: 10, turnsLeft: 2, sourceId: 's_multi', sourceSpellId: 'berserker_ironclad_strike', sourceKind: 'spell' },
    ];
    let rows = buildInspectEffectRows(caster).filter((r) => r.kind === 'buff');
    expect(rows).toHaveLength(1);
    expect(rows[0].stacks).toBeUndefined();
    expect(rows[0].summary).toContain('+4% All Res');
    expect(rows[0].summary).toContain('+10% All Elem');

    caster.buffs.push(
      { stat: 'all_res', amount: 4, turnsLeft: 2, sourceId: 's_multi', sourceSpellId: 'berserker_ironclad_strike', sourceKind: 'spell' },
      { stat: 'all_elem', amount: 10, turnsLeft: 2, sourceId: 's_multi', sourceSpellId: 'berserker_ironclad_strike', sourceKind: 'spell' },
    );
    rows = buildInspectEffectRows(caster).filter((r) => r.kind === 'buff');
    expect(rows).toHaveLength(1);
    expect(rows[0].stacks).toBe(2);
    expect(rows[0].summary).toContain('+8% All Res');
    expect(rows[0].summary).toContain('+20% All Elem');
  });

  it('keeps stacks with different turnsLeft on separate rows and appends Ironclad Strike bonusDmgPerBuffSource', () => {
    const { caster } = setupDeterministicDuel('berserker');
    caster.buffs = [
      { stat: 'all_res', amount: 4, turnsLeft: 2, sourceId: 'berserker_ironclad_strike', sourceSpellId: 'berserker_ironclad_strike', sourceKind: 'spell' },
      { stat: 'all_res', amount: 4, turnsLeft: 2, sourceId: 'berserker_ironclad_strike', sourceSpellId: 'berserker_ironclad_strike', sourceKind: 'spell' },
      { stat: 'all_res', amount: 4, turnsLeft: 1, sourceId: 'berserker_ironclad_strike', sourceSpellId: 'berserker_ironclad_strike', sourceKind: 'spell' },
    ];
    const rows = buildInspectEffectRows(caster).filter((r) => r.kind === 'buff');
    expect(rows).toHaveLength(2);
    const twoTurn = rows.find((r) => r.turnsLeft === 2)!;
    const oneTurn = rows.find((r) => r.turnsLeft === 1)!;
    expect(twoTurn.stacks).toBe(2);
    expect(twoTurn.summary).toBe('+8% All Res, +10 Base Dmg');
    expect(twoTurn.sourceSpellId).toBe('berserker_ironclad_strike');
    expect(oneTurn.stacks).toBeUndefined();
    expect(oneTurn.summary).toBe('+4% All Res, +5 Base Dmg');
  });

  it('keeps shields and statuses on separate rows sharing sourceSpellId', () => {
    const { caster } = setupDeterministicDuel('berserker');
    addShieldToUnit(caster, 50, 2, 'berserker_tectonic_bastion', 'Tectonic Bastion', 'berserker_tectonic_bastion', 'spell');
    caster.statuses = [
      { kind: 'vulnerable', value: 20, turnsLeft: 2, sourceSpellId: 'berserker_tectonic_bastion', sourceKind: 'spell' },
    ];
    caster.buffs = [
      { stat: 'all_res', amount: 4, turnsLeft: 2, sourceId: 'berserker_tectonic_bastion', sourceSpellId: 'berserker_tectonic_bastion', sourceKind: 'spell' },
    ];
    const rows = buildInspectEffectRows(caster).filter((r) => r.sourceSpellId === 'berserker_tectonic_bastion');
    expect(rows.map((r) => r.kind)).toEqual(['shield', 'status', 'buff']);
  });
});

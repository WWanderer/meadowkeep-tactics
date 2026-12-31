import { describe, expect, it, vi } from 'vitest';
import { createAllHeroes } from '../src/data/classes.ts';
import { getUnitSpell } from '../src/data/spells.ts';
import { chooseNextAlliedSummonAction } from '../src/engine/ai.ts';
import {
  addShieldToUnit,
  applyDamageToUnit,
  calcElementalDamage,
  castSpell,
  endTurn,
  getAuraElemBonus,
  getAuraGuilePenalty,
  getLockPenalty,
  startCombat,
} from '../src/engine/combat.ts';
import { generateDungeonRoom } from '../src/engine/dungeon.ts';
import { getAoECells } from '../src/engine/grid.ts';
import { investCharacteristic } from '../src/engine/progression.ts';
import { createInitialSave, loadSave } from '../src/engine/save.ts';
import { type CombatState, type TileType, zeroElementStats } from '../src/types.ts';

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

function setupSummonerCombat(level = 20) {
  const vesper = createAllHeroes().find((h) => h.classId === 'summoner')!;
  vesper.level = level;
  vesper.baseStats.elem = zeroElementStats();
  vesper.baseStats.res = zeroElementStats();
  const state = generateDungeonRoom(0, [vesper], []);
  makeFlatArena(state);

  const caster = state.units.find((u) => u.classId === 'summoner')!;
  const enemy = state.units.find((u) => u.team === 'enemy')!;
  for (const u of state.units) {
    if (u.id !== caster.id && u.id !== enemy.id) {
      u.alive = false;
    }
    u.res = zeroElementStats();
    u.buffs = [];
    u.statuses = [];
    u.shield = 0;
    u.eliteModifiers = undefined;
  }
  caster.pos = { x: 4, y: 4 };
  caster.hp = caster.maxHp;
  caster.facing = { x: 1, y: 0 };
  enemy.pos = { x: 8, y: 4 };
  enemy.hp = 500;
  enemy.maxHp = 500;
  enemy.facing = { x: 1, y: 0 };

  startCombat(state);
  state.activeIndex = state.turnOrder.indexOf(caster.id);
  caster.ap = 20;
  caster.mp = 6;
  caster.cooldowns = {};
  caster.castsThisTurn = {};
  return { state, caster, enemy };
}

describe('Summoner Class Rework', () => {
  it('enforces global cap of 2 summons and max 1 per species', () => {
    const { state, caster } = setupSummonerCombat();

    expect(castSpell(state, caster.id, 'summoner_summon_sprite', { x: 5, y: 4 }).ok).toBe(true);
    expect(castSpell(state, caster.id, 'summoner_summon_golem', { x: 3, y: 4 }).ok).toBe(true);
    const living1 = state.units.filter((u) => u.alive && u.isSummon && u.ownerUnitId === caster.id);
    expect(living1.map((u) => u.summonKind)).toEqual(['sprite', 'golem']);

    // Re-summoning an already-active species replaces that same species (keeps golem alive)
    caster.cooldowns = {};
    caster.castsThisTurn = {};
    expect(castSpell(state, caster.id, 'summoner_summon_sprite', { x: 4, y: 5 }).ok).toBe(true);
    const living2 = state.units.filter((u) => u.alive && u.isSummon && u.ownerUnitId === caster.id);
    expect(living2).toHaveLength(2);
    expect(living2.filter((u) => u.summonKind === 'sprite')).toHaveLength(1);
    expect(living2.filter((u) => u.summonKind === 'golem')).toHaveLength(1);

    // Summoning a 3rd distinct species replaces the oldest active summon (golem)
    caster.cooldowns = {};
    caster.castsThisTurn = {};
    expect(castSpell(state, caster.id, 'summoner_summon_imp', { x: 4, y: 3 }).ok).toBe(true);
    const living3 = state.units.filter((u) => u.alive && u.isSummon && u.ownerUnitId === caster.id);
    expect(living3).toHaveLength(2);
    expect(living3.map((u) => u.summonKind).sort((a, b) => (a ?? '').localeCompare(b ?? ''))).toEqual(['imp', 'sprite']);
  });

  it('keeps elemental summons fixed while Artificer neutral turret stays adaptive', () => {
    const artificer = createAllHeroes().find((h) => h.classId === 'artificer')!;
    artificer.baseStats.elem = zeroElementStats();
    artificer.baseStats.elem.fire = 90;
    const state = generateDungeonRoom(0, [artificer], []);
    makeFlatArena(state);
    const art = state.units.find((u) => u.classId === 'artificer')!;
    for (const u of state.units) {
      if (u.id !== art.id) u.alive = false;
    }
    art.pos = { x: 4, y: 4 };
    startCombat(state);
    state.activeIndex = state.turnOrder.indexOf(art.id);
    art.ap = 10;

    expect(castSpell(state, art.id, 'artificer_deploy_turret', { x: 5, y: 4 }).ok).toBe(true);
    const turret = state.units.find((u) => u.isSummon && u.ownerUnitId === art.id)!;
    expect(turret.bestElement).toBe('fire');
    expect(getUnitSpell(turret, 'summon_turret_shot')?.element).toBe('fire');
  });

  it('uses dedicated tackle/flee ratio for lock penalty and allows level-up allocation', () => {
    const vesper = createAllHeroes().find((h) => h.classId === 'summoner')!;
    vesper.level = 5; // 60 char points
    expect(investCharacteristic(vesper, 'tackle', 2)).toBe(2);
    expect(investCharacteristic(vesper, 'flee', 3)).toBe(3);
    expect(vesper.charPointsAlloc?.tackle).toBe(2);
    expect(vesper.charPointsAlloc?.flee).toBe(3);

    const { state, caster, enemy } = setupSummonerCombat();
    caster.pos = { x: 4, y: 4 };
    enemy.pos = { x: 5, y: 4 };
    enemy.heavyLocker = false;
    enemy.tackle = 10;
    caster.flee = 22; // >= 2*10 + 2 -> 0 lock tax
    expect(getLockPenalty(state, caster)).toEqual({ mpTax: 0, apTax: 0, lockedByHeavy: false });

    caster.flee = 10;
    caster.ap = 6;
    caster.mp = 4;
    expect(getLockPenalty(state, caster)).toEqual({ mpTax: 2, apTax: 3, lockedByHeavy: false });
  });

  it('applies fortify (-25%) and combines additively with vulnerable (+25%)', () => {
    const base = calcElementalDamage(100, 0, 0, 0, false, 0, false);
    const fort = calcElementalDamage(100, 0, 0, 0, false, 0, true);
    const vuln = calcElementalDamage(100, 0, 0, 0, true, 0, false);
    const both = calcElementalDamage(100, 0, 0, 0, true, 0, true);

    expect(base).toBe(100);
    expect(fort).toBe(75);
    expect(vuln).toBe(125);
    expect(both).toBe(100);
  });

  it('splits raw damage 50/50 on Link before each unit applies resistance and shield', () => {
    const { state, caster, enemy } = setupSummonerCombat();
    expect(castSpell(state, caster.id, 'summoner_summon_golem', { x: 5, y: 4 }).ok).toBe(true);
    const golem = state.units.find((u) => u.isSummon && u.summonKind === 'golem')!;
    expect(castSpell(state, caster.id, 'summoner_link', golem.pos).ok).toBe(true);

    caster.res = { ...zeroElementStats(), fire: 50 };
    golem.res = zeroElementStats();
    caster.shield = 0;
    golem.shield = 0;
    const casterHpBefore = caster.hp;
    const golemHpBefore = golem.hp;

    // Enemy attacks linked caster with 40 raw fire dmg -> 20 raw each -> caster takes 10 (50% res), golem takes 20
    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    enemy.pos = { x: 4, y: 5 };
    enemy.ap = 6;
    enemy.elem = zeroElementStats();
    enemy.customSpells = {
      test_fire: {
        id: 'test_fire',
        name: 'Test Fire',
        element: 'fire',
        unlockLevel: 1,
        apCost: 2,
        minRange: 1,
        maxRange: 3,
        rangeType: 'any',
        requiresLoS: false,
        aoe: 'single',
        cooldown: 0,
        maxCastsPerTurn: 1,
        targetKind: 'enemy',
        color: '#ef4444',
        vfx: 'beam',
        effects: [{ kind: 'damage', amount: 40, element: 'fire', target: 'enemy' }],
      },
    };
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.99); // prevent crit
    try {
      expect(castSpell(state, enemy.id, 'test_fire', caster.pos).ok).toBe(true);
    } finally {
      spy.mockRestore();
    }
    expect(casterHpBefore - caster.hp).toBe(10);
    expect(golemHpBefore - golem.hp).toBe(20);
  });

  it('Recall refunds half remaining CD, or half AP cost when CD refund is 0', () => {
    const { state, caster } = setupSummonerCombat();
    expect(castSpell(state, caster.id, 'summoner_summon_golem', { x: 5, y: 4 }).ok).toBe(true);
    const golem = state.units.find((u) => u.isSummon && u.summonKind === 'golem')!;
    expect(caster.cooldowns.summoner_summon_golem).toBe(5);

    expect(castSpell(state, caster.id, 'summoner_recall', golem.pos).ok).toBe(true);
    expect(golem.alive).toBe(false);
    expect(caster.cooldowns.summoner_summon_golem).toBe(3); // 5 - floor(5/2)

    // AP fallback when remaining CD is 1 (floor(1/2) === 0)
    caster.cooldowns.summoner_summon_sprite = 0;
    expect(castSpell(state, caster.id, 'summoner_summon_sprite', { x: 5, y: 4 }).ok).toBe(true);
    const sprite = state.units.find((u) => u.isSummon && u.summonKind === 'sprite')!;
    caster.cooldowns.summoner_summon_sprite = 1;
    caster.cooldowns.summoner_recall = 0;
    caster.castsThisTurn.summoner_recall = 0;
    caster.ap = 6;
    expect(castSpell(state, caster.id, 'summoner_recall', sprite.pos).ok).toBe(true);
    // -1 AP cost + floor(3/2)=1 AP refund => 6
    expect(caster.ap).toBe(6);
  });

  it('Transpose swaps 2 owned summons or 1 summon with Summoner', () => {
    const { state, caster } = setupSummonerCombat();
    expect(castSpell(state, caster.id, 'summoner_summon_sprite', { x: 5, y: 4 }).ok).toBe(true);
    expect(castSpell(state, caster.id, 'summoner_summon_golem', { x: 3, y: 4 }).ok).toBe(true);
    const sprite = state.units.find((u) => u.isSummon && u.summonKind === 'sprite')!;
    const golem = state.units.find((u) => u.isSummon && u.summonKind === 'golem')!;

    expect(castSpell(state, caster.id, 'summoner_transpose', sprite.pos, golem.pos).ok).toBe(true);
    expect(sprite.pos).toEqual({ x: 3, y: 4 });
    expect(golem.pos).toEqual({ x: 5, y: 4 });

    caster.cooldowns = {};
    caster.castsThisTurn = {};
    expect(castSpell(state, caster.id, 'summoner_transpose', caster.pos, golem.pos).ok).toBe(true);
    expect(caster.pos).toEqual({ x: 5, y: 4 });
    expect(golem.pos).toEqual({ x: 4, y: 4 });
  });

  it('Leash prioritizes marked enemy for offensive summons', () => {
    const { state, caster, enemy } = setupSummonerCombat();
    const enemy2 = state.units.find((u) => u.team === 'enemy' && u.id !== enemy.id)!;
    enemy2.alive = true;
    enemy2.pos = { x: 6, y: 5 };
    enemy2.hp = 50;
    enemy2.maxHp = 50;
    enemy.pos = { x: 7, y: 4 };
    enemy.hp = 500;
    enemy.maxHp = 500;

    expect(castSpell(state, caster.id, 'summoner_summon_sprite', { x: 5, y: 4 }).ok).toBe(true);
    expect(castSpell(state, caster.id, 'summoner_leash', enemy.pos).ok).toBe(true);

    const sprite = state.units.find((u) => u.isSummon && u.summonKind === 'sprite')!;
    state.activeIndex = state.turnOrder.indexOf(sprite.id);
    const action = chooseNextAlliedSummonAction(state);
    expect(action).not.toBeNull();
    expect(action?.kind).toBe('cast');
    expect(action?.target).toEqual(enemy.pos);
  });

  it('Grasp of Roots pulls enemies toward Living Tree, Timber Slam drains MP, and Coup de Grâce stacks critMult on kill', () => {
    const { state, caster, enemy } = setupSummonerCombat();
    expect(castSpell(state, caster.id, 'summoner_summon_tree', { x: 5, y: 4 }).ok).toBe(true);
    const tree = state.units.find((u) => u.isSummon && u.summonKind === 'living_tree')!;
    expect(tree.activeAura?.kind).toBe('overgrowth');
    expect(tree.activeAura?.radius).toBe(2);
    enemy.pos = { x: 8, y: 4 };
    state.activeIndex = state.turnOrder.indexOf(tree.id);
    tree.ap = 6;
    expect(castSpell(state, tree.id, 'summon_tree_grasp', enemy.pos).ok).toBe(true);
    expect(enemy.pos.x).toBe(6); // pulled 2 tiles toward tree at (5,4)
    expect(getAuraGuilePenalty(state, enemy)).toBe(15);

    const spy = vi.spyOn(Math, 'random').mockReturnValue(0); // force drain success
    try {
      expect(castSpell(state, tree.id, 'summon_tree_slam', enemy.pos).ok).toBe(true);
    } finally {
      spy.mockRestore();
    }
    expect(enemy.statuses.some((s) => s.kind === 'mp_drain')).toBe(true);

    state.activeIndex = state.turnOrder.indexOf(caster.id);
    caster.ap = 10;
    caster.cooldowns = {};
    caster.castsThisTurn = {};
    expect(castSpell(state, caster.id, 'summoner_summon_imp', { x: 5, y: 5 }).ok).toBe(true);
    const imp = state.units.find((u) => u.isSummon && u.summonKind === 'imp')!;
    imp.pos = { x: 6, y: 5 };
    enemy.pos = { x: 7, y: 5 };
    enemy.facing = { x: 1, y: 0 }; // imp is behind enemy
    enemy.hp = 5;
    state.activeIndex = state.turnOrder.indexOf(imp.id);
    imp.ap = 6;
    const beforeMult = imp.critMult ?? 1.5;
    expect(castSpell(state, imp.id, 'summon_imp_coup', enemy.pos).ok).toBe(true);
    expect(enemy.alive).toBe(false);
    expect(imp.critMult).toBeCloseTo(beforeMult + 0.25);
  });

  it('applies Fortify once on summons, excludes Summoner from cross1 buffs/wards, and expires Earthen Ward shield after 2t', () => {
    const { state, caster } = setupSummonerCombat();
    expect(castSpell(state, caster.id, 'summoner_summon_golem', { x: 5, y: 4 }).ok).toBe(true);
    const golem = state.units.find((u) => u.isSummon && u.summonKind === 'golem')!;

    const fortRes = castSpell(state, caster.id, 'summoner_fortify', caster.pos);
    expect(fortRes.ok).toBe(true);
    const fortEvents = fortRes.events.filter((e) => e.type === 'status' && e.unitId === golem.id && e.label.startsWith('Fortify'));
    expect(fortEvents).toHaveLength(1);
    expect(caster.statuses.some((s) => s.kind === 'fortify')).toBe(false);

    expect(castSpell(state, caster.id, 'summoner_flow_state', caster.pos).ok).toBe(true);
    expect(caster.buffs.some((b) => b.stat === 'ap')).toBe(false);
    expect(golem.buffs.some((b) => b.stat === 'ap')).toBe(true);

    expect(castSpell(state, caster.id, 'summoner_malevolence', caster.pos).ok).toBe(true);
    expect(caster.buffs.some((b) => b.stat === 'dmg_pct')).toBe(false);

    expect(castSpell(state, caster.id, 'summoner_tailwind', caster.pos).ok).toBe(true);
    expect(caster.buffs.some((b) => b.stat === 'mp')).toBe(false);

    expect(castSpell(state, caster.id, 'summoner_earthen_ward', golem.pos).ok).toBe(true);
    expect(caster.shield).toBe(0);
    expect(golem.shield).toBeGreaterThan(0);
    expect(golem.shieldTimers?.[0]?.turnsLeft).toBe(2);

    // Earthen Ward 2t shield expires at end of golem's 2nd turn (3 living units: caster, golem, enemy)
    state.activeIndex = state.turnOrder.indexOf(golem.id);
    endTurn(state); // golem ends turn 1 (turnsLeft: 2 -> 1)
    expect(golem.shield).toBeGreaterThan(0);
    endTurn(state); // enemy ends turn
    endTurn(state); // caster ends turn
    expect(golem.shield).toBeGreaterThan(0); // golem still has shield at start of turn 2
    endTurn(state); // golem ends turn 2 (turnsLeft: 1 -> 0, expires)
    expect(golem.shield).toBe(0);
  });

  it('activates Naiad Tidal Renewal (5% missing HP on turn end) and Baby Dragon Draconic Fervor (+25% elem)', () => {
    const { state, caster } = setupSummonerCombat();
    expect(castSpell(state, caster.id, 'summoner_summon_naiad', { x: 5, y: 4 }).ok).toBe(true);
    const naiad = state.units.find((u) => u.isSummon && u.summonKind === 'naiad')!;
    expect(naiad.activeAura?.kind).toBe('tidal_renewal');
    expect(naiad.activeAura?.radius).toBe(2);

    caster.hp = caster.maxHp - 100;
    endTurn(state); // caster ends turn adjacent to naiad -> heals 5% of 100 = 5 HP
    expect(caster.hp).toBe(caster.maxHp - 95);

    state.activeIndex = state.turnOrder.indexOf(caster.id);
    caster.ap = 10;
    caster.cooldowns = {};
    caster.castsThisTurn = {};
    expect(castSpell(state, caster.id, 'summoner_summon_dragon', { x: 4, y: 5 }).ok).toBe(true);
    const dragon = state.units.find((u) => u.isSummon && u.summonKind === 'baby_dragon')!;
    expect(dragon.activeAura?.kind).toBe('draconic_fervor');
    expect(dragon.activeAura?.radius).toBe(2);
    expect(getAuraElemBonus(state, caster)).toBe(25);
  });

  it('migrates old Summoner spellIds and missing tackle/flee allocations on loadSave', () => {
    const save = createInitialSave();
    const vesper = save.roster!.find((h) => h.classId === 'summoner')!;
    vesper.spellIds = ['summoner_dew_dart', 'summoner_spirit_link'];
    vesper.spellRanks = { summoner_dew_dart: 2 };
    if (vesper.charPointsAlloc) {
      Reflect.deleteProperty(vesper.charPointsAlloc, 'tackle');
      Reflect.deleteProperty(vesper.charPointsAlloc, 'flee');
    }

    const fakeStorage = {
      getItem: () => JSON.stringify(save),
    };
    const loaded = loadSave(fakeStorage);
    const loadedVesper = loaded.roster!.find((h) => h.classId === 'summoner')!;
    expect(loadedVesper.spellIds).toContain('summoner_summon_sprite');
    expect(loadedVesper.spellIds).toContain('summoner_transpose');
    expect(loadedVesper.spellRanks?.summoner_dew_dart).toBeUndefined();
    expect(loadedVesper.charPointsAlloc?.tackle).toBe(0);
    expect(loadedVesper.charPointsAlloc?.flee).toBe(0);
  });

  it('standardizes AoE geometries: cross1 === circle1 (5), cross2 (9), circle2 (13)', () => {
    const center = { x: 5, y: 5 };
    const cross1 = getAoECells(center, center, 'cross1', 12, 12);
    const circle1 = getAoECells(center, center, 'circle1', 12, 12);
    const cross2 = getAoECells(center, center, 'cross2', 12, 12);
    const circle2 = getAoECells(center, center, 'circle2', 12, 12);
    expect(cross1).toHaveLength(5);
    expect(circle1).toHaveLength(5);
    expect(circle1).toEqual(expect.arrayContaining(cross1));
    expect(cross2).toHaveLength(9);
    expect(cross2).toContainEqual({ x: 5, y: 3 });
    expect(cross2).toContainEqual({ x: 5, y: 7 });
    expect(cross2).toContainEqual({ x: 3, y: 5 });
    expect(cross2).toContainEqual({ x: 7, y: 5 });
    expect(circle2).toHaveLength(13);
  });

  it('scales summon sub-spells with summon rank and grants +1 Summon AP at Rank 3', () => {
    const { state, caster } = setupSummonerCombat();
    caster.spellRanks = { ...caster.spellRanks, summoner_summon_sprite: 3 };
    expect(castSpell(state, caster.id, 'summoner_summon_sprite', { x: 5, y: 4 }).ok).toBe(true);
    expect(caster.cooldowns.summoner_summon_sprite).toBe(4); // keeps base CD instead of -1 CD

    const sprite = state.units.find((u) => u.isSummon && u.summonKind === 'sprite')!;
    expect(sprite.ap).toBe(7);
    expect(sprite.maxAp).toBe(7);
    expect(sprite.spellRanks?.summon_sprite_dart).toBe(3);
    const dart = getUnitSpell(sprite, 'summon_sprite_dart')!;
    const dmgEff = dart.effects.find((e) => e.kind === 'damage')!;
    expect(dmgEff.amount).toBe(Math.round(14 * 1.4)); // Rank 3 multiplier
  });

  it('keeps 1t Flow State AP buff active for the target hero turn and expires at end of turn', () => {
    const vesper = createAllHeroes().find((h) => h.classId === 'summoner')!;
    const mila = createAllHeroes().find((h) => h.classId === 'healer')!;
    vesper.level = 10;
    mila.level = 10;
    const state = generateDungeonRoom(0, [vesper, mila], []);
    makeFlatArena(state);
    const vUnit = state.units.find((u) => u.classId === 'summoner')!;
    const mUnit = state.units.find((u) => u.classId === 'healer')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    for (const u of state.units) {
      if (u.id !== vUnit.id && u.id !== mUnit.id && u.id !== enemy.id) u.alive = false;
    }
    vUnit.pos = { x: 4, y: 4 };
    mUnit.pos = { x: 5, y: 4 };
    enemy.pos = { x: 10, y: 10 };
    startCombat(state);
    state.turnOrder = [vUnit.id, mUnit.id, enemy.id];
    state.activeIndex = 0;
    vUnit.ap = 6;
    const baseAp = mUnit.maxAp;

    expect(castSpell(state, vUnit.id, 'summoner_flow_state', mUnit.pos).ok).toBe(true);
    expect(mUnit.buffs.some((b) => b.stat === 'ap' && b.turnsLeft === 1)).toBe(true);

    // Ending Vesper's turn starts Mila's turn — Mila MUST have baseAp + 1 (7 AP)
    endTurn(state);
    expect(state.turnOrder[state.activeIndex]).toBe(mUnit.id);
    expect(mUnit.ap).toBe(baseAp + 1);
    expect(mUnit.buffs.some((b) => b.stat === 'ap')).toBe(true);

    // Ending Mila's turn expires the 1t buff; Mila's next turn starts back at baseAp (6 AP)
    endTurn(state); // enemy turn
    expect(mUnit.buffs.some((b) => b.stat === 'ap')).toBe(false);
    endTurn(state); // back to Vesper
    endTurn(state); // back to Mila
    expect(mUnit.ap).toBe(baseAp);
  });

  it('tracks all shields in shieldTimers, overwrites same timed source, stacks permanent/different sources, and absorbs soonest-expiring first', () => {
    const { state, caster } = setupSummonerCombat();
    caster.shield = 0;

    // Permanent shield (e.g., Boss Phase 2 / Bulwark) accumulates inside shieldTimers
    addShieldToUnit(caster, 10, undefined, 'elite_bulwark', 'Bulwark');
    addShieldToUnit(caster, 5, undefined, 'elite_bulwark', 'Bulwark');
    expect(caster.shield).toBe(15);
    expect(caster.shieldTimers).toEqual([
      { sourceId: 'elite_bulwark', label: 'Bulwark', amount: 15, turnsLeft: undefined },
    ]);

    // Source A applied with 20 (2t)
    addShieldToUnit(caster, 20, 2, 'spell_a', 'Spell A');
    expect(caster.shield).toBe(35);
    expect(caster.shieldTimers?.find((t) => t.sourceId === 'spell_a')).toEqual({
      sourceId: 'spell_a',
      label: 'Spell A',
      amount: 20,
      turnsLeft: 2,
    });

    // Source B applied with 10 (1t) -> stacks additively
    addShieldToUnit(caster, 10, 1, 'spell_b', 'Spell B');
    expect(caster.shield).toBe(45);
    expect(caster.shieldTimers).toHaveLength(3);

    // Re-applying Source A overwrites unconditionally (20 -> 12) and resets turnsLeft to 2
    const entryA = caster.shieldTimers!.find((t) => t.sourceId === 'spell_a')!;
    entryA.turnsLeft = 1;
    addShieldToUnit(caster, 12, 2, 'spell_a', 'Spell A');
    expect(caster.shield).toBe(37); // 15 permanent + 10 (B) + 12 (A)
    expect(caster.shieldTimers?.find((t) => t.sourceId === 'spell_a')).toEqual({
      sourceId: 'spell_a',
      label: 'Spell A',
      amount: 12,
      turnsLeft: 2,
    });

    // Damage absorbs soonest-expiring timed shield first (Source B: 1t, then A: 2t, then permanent)
    const events: Parameters<typeof applyDamageToUnit>[3] = [];
    applyDamageToUnit(caster, 14, 'earth', events);
    expect(caster.shield).toBe(23); // 10 from B + 4 from A
    expect(caster.shieldTimers).toEqual([
      { sourceId: 'elite_bulwark', label: 'Bulwark', amount: 15, turnsLeft: undefined },
      { sourceId: 'spell_a', label: 'Spell A', amount: 8, turnsLeft: 2 },
    ]);

    // Expiring remaining timed shield leaves the 15 permanent shield intact and synced
    endTurn(state); // caster ends turn (A: 2 -> 1)
    expect(caster.shield).toBe(23);
    state.activeIndex = state.turnOrder.indexOf(caster.id);
    endTurn(state); // caster ends turn (A: 1 -> 0, expires)
    expect(caster.shield).toBe(15);
    expect(caster.shieldTimers).toEqual([
      { sourceId: 'elite_bulwark', label: 'Bulwark', amount: 15, turnsLeft: undefined },
    ]);
  });
});

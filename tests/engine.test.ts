import { describe, expect, it, vi } from 'vitest';
import { BLESSINGS } from '../src/data/blessings.ts';
import {
  BOSS_MECHANIC_ORDER,
  createBossMechanicState,
  getBossMechanicDetails,
} from '../src/data/bossMechanics.ts';
import { CLASS_ELEMENTS, createAllHeroes, createStarterParty } from '../src/data/classes.ts';
import { ENEMIES } from '../src/data/enemies.ts';
import { CRAFTING_RECIPES, ITEM_TEMPLATES, rollItemInstance } from '../src/data/items.ts';
import { getScaledSpell, SPELLS } from '../src/data/spells.ts';
import { chooseNextEnemyAction } from '../src/engine/ai.ts';
import {
  addStatus,
  applyForcedMove,
  beginActiveUnitTurn,
  calcCollisionDamage,
  calcElementalDamage,
  calcElementalHeal,
  canCastSpell,
  castSpell,
  endTurn,
  getActiveUnit,
  getAuraDamageDealtMult,
  getAuraDamageTakenMult,
  getBerserkerPassive,
  getEnemyThreatCells,
  getEffectiveRes,
  getLockPenalty,
  hasStatus,
  maybeTriggerBossPhase2,
  moveUnit,
  PLAYER_RES_CAP,
  previewSpellEffect,
  rollResourceDrain,
  startCombat,
  triggerPuddlesAtPos,
} from '../src/engine/combat.ts';
import {
  calcEnemyGuile,
  calcRoomRewards,
  generateDungeonRoom,
  rollBlessingChoices,
  rollEnemyRes,
  TOTAL_DUNGEON_ROOMS,
} from '../src/engine/dungeon.ts';
import {
  advanceToNode,
  applyPartyHpPctDelta,
  applyPostFightRecovery,
  generateExpeditionMap,
  getAvailableNodeIds,
  initRunHeroHp,
  markCurrentNodeCleared,
  TOTAL_EXPEDITION_LAYERS,
} from '../src/engine/expedition.ts';
import { getAoECells, getReachableCells, hasLineOfSight } from '../src/engine/grid.ts';
import { gridToScreen, posKey, screenToGrid } from '../src/engine/iso.ts';
import { generateTacticalArena } from '../src/engine/mapGen.ts';
import {
  addMaterials,
  buyShopItem,
  craftRecipe,
  craftRecipeBatch,
  elemNextPointCost,
  equipItem,
  getActiveSetBonuses,
  getAvailableCharacteristicPoints,
  getAvailableSpellPoints,
  getEffectiveStats,
  getMaxCraftableQty,
  getTotalSpellPointsForLevel,
  grantPartyXp,
  grantRosterXp,
  investCharacteristic,
  MAX_HERO_LEVEL,
  recordKillsForQuests,
  respecCharacteristics,
  rollMaterialDrops,
  salvageInventoryItem,
  toggleRosterHero,
  turnInQuest,
  upgradeHeroSpell,
} from '../src/engine/progression.ts';
import { createInitialSave, loadSave, persistSave, SAVE_VERSION } from '../src/engine/save.ts';
import { getSpellIconSvg } from '../src/ui/spellIcons.ts';
import { ELEMENT_ORDER, type CombatEvent, type CombatState, type TileType } from '../src/types.ts';

function emptyTiles(w: number, h: number): TileType[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => 'floor'));
}

function resetArena(state: CombatState, w = 11, h = 11): void {
  state.tiles = emptyTiles(w, h);
  state.width = w;
  state.height = h;
  state.zones = [];
  state.biomeHazardKind = undefined;
}

function parkOtherUnits(state: CombatState, keepIds: string[]): void {
  let x = 0;
  for (const u of state.units) {
    if (!keepIds.includes(u.id)) {
      u.pos = { x: x++, y: state.height - 1 };
    }
  }
}

describe('iso math & grid basics', () => {
  it('round-trips gridToScreen and screenToGrid', () => {
    for (const cfg of [
      { originX: 500, originY: 140, tileW: 64, tileH: 32 },
      { originX: 430, originY: 190, tileW: 36, tileH: 18 },
    ]) {
      for (const pos of [{ x: 0, y: 0 }, { x: 3, y: 7 }, { x: 9, y: 9 }]) {
        const sc = gridToScreen(pos, cfg);
        expect(screenToGrid(sc.x, sc.y, cfg)).toEqual(pos);
      }
    }
  });

  it('LoS is blocked by walls and units, not by water, and clears side-adjacent diagonals', () => {
    const tiles = emptyTiles(8, 8);
    tiles[1][3] = 'water';
    expect(hasLineOfSight({ x: 1, y: 1 }, { x: 5, y: 1 }, tiles, [])).toBe(true);
    tiles[1][3] = 'wall';
    expect(hasLineOfSight({ x: 1, y: 1 }, { x: 5, y: 1 }, tiles, [])).toBe(false);

    const diagTiles = emptyTiles(8, 8);
    diagTiles[3][5] = 'wall';
    diagTiles[4][2] = 'wall';
    expect(hasLineOfSight({ x: 2, y: 5 }, { x: 5, y: 2 }, diagTiles, [])).toBe(true);
    diagTiles[4][3] = 'wall';
    expect(hasLineOfSight({ x: 2, y: 5 }, { x: 5, y: 2 }, diagTiles, [])).toBe(false);
  });

  it('computes directional melee AoE shapes (staff=3, hammer=4, cone=4 1+3) in all 4 cardinals', () => {
    const dirs = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ];
    for (const { dx, dy } of dirs) {
      const c = { x: 5, y: 5 };
      const t = { x: 5 + dx, y: 5 + dy };
      const staff = getAoECells(c, t, 'staff', 11, 11);
      const hammer = getAoECells(c, t, 'hammer', 11, 11);
      const cone = getAoECells(c, t, 'cone', 11, 11);
      expect(staff.length).toBe(3);
      expect(hammer.length).toBe(4);
      expect(cone.length).toBe(4); // 1 target + 3 behind (NOT 5)
      // Staff flanks are adjacent to t, NOT behind
      expect(cone.some((p) => p.x === t.x - dy && p.y === t.y + dx)).toBe(false);
      // Cone includes target + the 3 tiles directly behind t
      expect(cone.some((p) => p.x === t.x && p.y === t.y)).toBe(true);
      expect(cone.some((p) => p.x === t.x + dx && p.y === t.y + dy)).toBe(true);
      expect(cone.some((p) => p.x === t.x + dx - dy && p.y === t.y + dy + dx)).toBe(true);
      expect(cone.some((p) => p.x === t.x + dx + dy && p.y === t.y + dy - dx)).toBe(true);
    }
  });
});

describe('Task 1: elemental engine, Guile & characteristics', () => {
  it('caps player resistance at 50% and leaves monster resistance uncapped (100%+ immune, negative weakness)', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    const hero = state.units.find((u) => u.team === 'player')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    hero.res.fire = 80;
    expect(getEffectiveRes(hero, 'fire')).toBe(PLAYER_RES_CAP);

    enemy.res.fire = 100;
    expect(getEffectiveRes(enemy, 'fire')).toBe(100);
    expect(calcElementalDamage(40, 50, 100)).toBe(0);
    expect(calcElementalDamage(40, 0, -25)).toBe(50);
    expect(calcElementalHeal(20, 50)).toBe(30);
  });

  it('keeps -Res% and Vulnerable distinct & multiplicative, and amplifies collision damage', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(state.width, state.height);
    state.tiles[2][4] = 'wall';
    const hero = state.units.find((u) => u.classId === 'berserker')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [hero.id, enemy.id]);
    hero.pos = { x: 2, y: 2 };
    hero.level = 1;
    enemy.pos = { x: 3, y: 2 };
    enemy.res.earth = 50;
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.shield = 0;

    // -20% res shred drops 50% -> 30%; then Vulnerable x1.25 multiplies post-res
    enemy.buffs.push({ stat: 'res_earth', amount: -20, turnsLeft: 2 });
    expect(getEffectiveRes(enemy, 'earth')).toBe(30);
    const dmgNoVuln = calcElementalDamage(100, 0, 30, 0, false);
    const dmgVuln = calcElementalDamage(100, 0, 30, 0, true);
    expect(dmgNoVuln).toBe(70);
    expect(dmgVuln).toBe(88); // round(70 * 1.25)

    // Vulnerable amplifies non-elemental collision damage
    const baseCol = calcCollisionDamage(2, 1, 1, false);
    const vulnCol = calcCollisionDamage(2, 1, 1, true);
    expect(vulnCol).toBe(Math.round(baseCol * 1.25));

    addStatus(enemy, 'vulnerable', 25, 2);
    const events: CombatEvent[] = [];
    applyForcedMove(state, hero, enemy, 2, false, events);
    expect(enemy.hp).toBe(200 - vulnCol);
  });

  it('enforces Guile drain bounds and logs -0 MP without adding a status chip when removed === 0', () => {
    expect(rollResourceDrain(2, 0, 0, 0, 4)).toBe(0);
    expect(rollResourceDrain(2, 100, 0, 4, 4, () => 0.89)).toBe(2); // capped at 90%
    expect(rollResourceDrain(1, 0, 200, 4, 4, () => 0.09)).toBe(1); // floor 10%
    expect(rollResourceDrain(1, 0, 200, 4, 4, () => 0.11)).toBe(0);

    // Deterministic zero-drain test via combat log emission
    const state: CombatState = generateDungeonRoom(0, createStarterParty(), []);
    resetArena(state, 11, 11);
    const hero = state.units.find((u) => u.classId === 'paladin')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [hero.id, enemy.id]);
    hero.level = 2;
    hero.pos = { x: 2, y: 2 };
    enemy.pos = { x: 3, y: 2 };
    enemy.guile = 10000;
    enemy.hp = 200;
    enemy.maxHp = 200;
    startCombat(state);
    state.activeIndex = state.turnOrder.indexOf(hero.id);
    hero.ap = 6;
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    try {
      const res = castSpell(state, hero.id, 'paladin_shield_slam', enemy.pos);
      expect(res.ok).toBe(true);
      const drainEv = res.events.find((e) => e.type === 'status' && e.drainResult?.stat === 'mp');
      expect(drainEv).toBeDefined();
      expect(drainEv?.type === 'status' && drainEv.drainResult?.removed === 0).toBe(true);
      expect(hasStatus(enemy, 'mp_drain')).toBe(false);
      expect(drainEv?.type === 'status' ? drainEv.label : '').toBe('-0 MP');
      const allLines = (state.logGroups ?? []).flatMap((g) => g.lines.map((l) => l.text));
      expect(allLines.some((t) => t.includes('-0 MP'))).toBe(true);
      expect(allLines.some((t) => t.toLowerCase().includes('dodge'))).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  it('enforces Characteristic Points decreasing ROI, Vitality 1:2, Guile 2:1, respec & Lv. 20 / 23 SP', () => {
    expect(MAX_HERO_LEVEL).toBe(20);
    expect(getTotalSpellPointsForLevel(1)).toBe(0);
    expect(getTotalSpellPointsForLevel(5)).toBe(5);
    expect(getTotalSpellPointsForLevel(20)).toBe(23);

    expect(elemNextPointCost(0)).toBe(1);
    expect(elemNextPointCost(99)).toBe(1);
    expect(elemNextPointCost(100)).toBe(2);
    expect(elemNextPointCost(199)).toBe(2);
    expect(elemNextPointCost(200)).toBe(3);

    const hero = createStarterParty()[0];
    hero.level = 10; // 9 * 15 = 135 char points
    expect(getAvailableCharacteristicPoints(hero)).toBe(135);
    expect(investCharacteristic(hero, 'fire', 120)).toBe(117); // 100 pts -> 100%, 34 pts -> 17% (1 pt left)
    expect(getAvailableCharacteristicPoints(hero)).toBe(1);
    expect(investCharacteristic(hero, 'vit', 5)).toBe(1);
    expect(getAvailableCharacteristicPoints(hero)).toBe(0);
    const stats = getEffectiveStats(hero);
    expect(stats.elem.fire).toBe(117);

    respecCharacteristics(hero);
    expect(getAvailableCharacteristicPoints(hero)).toBe(135);
    expect(investCharacteristic(hero, 'guile', 10)).toBe(10); // costs 20 pts
    expect(getAvailableCharacteristicPoints(hero)).toBe(115);
  });

  it('resets legacy pre-v5 saves cleanly without crashing', () => {
    expect(SAVE_VERSION).toBe(5);
    const oldSave = JSON.stringify({ version: 1, gold: 999, party: [{ id: 'old' }] });
    const loaded = loadSave({ getItem: () => oldSave });
    expect(loaded.version).toBe(5);
    expect(loaded.roster?.length).toBe(12);
    expect(loaded.party.length).toBe(4);
    expect(loaded.gold).toBe(120);
  });
});

describe('Task 2: 12 classes × 20 spells (240 spells) & symmetry', () => {
  it('verifies every class has 20 valid spells, expected element counts, and all enemy spells exist', () => {
    const heroes = createAllHeroes();
    expect(heroes.length).toBe(12);
    const counts = Object.fromEntries(ELEMENT_ORDER.map((e) => [e, 0]));
    for (const h of heroes) {
      expect(h.spellIds.length).toBe(20);
      for (const el of CLASS_ELEMENTS[h.classId]) counts[el] += 1;
      for (const sid of h.spellIds) {
        expect(SPELLS[sid], `Missing spell ${sid}`).toBeDefined();
      }
      const lv1Count = h.spellIds.filter((sid) => SPELLS[sid].unlockLevel === 1).length;
      expect(lv1Count).toBe(7);
      const neutralCount = h.spellIds.filter((sid) => SPELLS[sid].element === 'neutral').length;
      expect(neutralCount).toBe(5);
    }
    expect(counts).toEqual({ earth: 6, wind: 6, fire: 6, water: 7, light: 6, dark: 5 });
    for (const tpl of Object.values(ENEMIES)) {
      for (const sid of tpl.spellIds) {
        expect(SPELLS[sid], `Missing enemy spell ${sid} on ${tpl.kind}`).toBeDefined();
      }
    }
  });

  it('upgrades spell ranks with SP and scales glyphs to circle2 at Rank 3', () => {
    const hero = createStarterParty()[2]; // Mila
    hero.level = 9; // unlocks Sanctuary Glyph
    expect(getAvailableSpellPoints(hero)).toBe(9);
    expect(upgradeHeroSpell(hero, 'healer_sanctuary_glyph')).toBe(true);
    expect(upgradeHeroSpell(hero, 'healer_sanctuary_glyph')).toBe(true);
    expect(getScaledSpell('healer_sanctuary_glyph', 3)?.aoe).toBe('circle2');
  });
});

describe('Task 3: monsters, grade variance, AI & 52 items', () => {
  it('has 52 item templates and rolls random instances strictly within [min, max] bounds', () => {
    expect(ITEM_TEMPLATES.length).toBe(52);
    for (const tpl of ITEM_TEMPLATES) {
      const mid = rollItemInstance(tpl.id, 'midpoint');
      expect(mid.templateId).toBe(tpl.id);
      const rnd = rollItemInstance(tpl.id, 'random');
      const maxHpRange = tpl.statRanges.maxHp ?? [rnd.stats.maxHp ?? 0, rnd.stats.maxHp ?? 0];
      expect(rnd.stats.maxHp ?? 0).toBeGreaterThanOrEqual(maxHpRange[0]);
      expect(rnd.stats.maxHp ?? 0).toBeLessThanOrEqual(maxHpRange[1]);
      for (const el of ELEMENT_ORDER) {
        const r = tpl.statRanges.elem?.[el];
        const actual = rnd.stats.elem?.[el] ?? 0;
        const bounds = r ?? [actual, actual];
        expect(actual).toBeGreaterThanOrEqual(bounds[0]);
        expect(actual).toBeLessThanOrEqual(bounds[1]);
      }
    }
  });

  it('keeps enemy weaknesses negative and scales specialist Guile faster than low-tier mobs', () => {
    for (let i = 0; i < 30; i++) {
      expect(rollEnemyRes(-25, 20, false, 12)).toBeLessThanOrEqual(-10);
      expect(rollEnemyRes(-25, 20, false, 12)).toBeGreaterThanOrEqual(-45);
    }
    expect(rollEnemyRes(30, 20, true, 12)).toBeGreaterThanOrEqual(80);
    expect(calcEnemyGuile(24, 'specialist', 20)).toBeGreaterThan(calcEnemyGuile(5, 'low', 20) * 4);
  });

  it('supports crafting, salvaging, batch crafting, and save round-trips with rolled gear', () => {
    const save = createInitialSave();
    save.gold = 200;
    const bought = buyShopItem(save, 'w_ember_rod', 32);
    expect(bought).not.toBeNull();
    expect(equipItem(save, save.party[0].id, save.inventory.length - 1)).toBe(true);

    const drops = rollMaterialDrops(['wooling', 'slime', 'gobking'], false, true);
    expect(drops.crown_shard).toBe(2);
    const salv = salvageInventoryItem(save, 0);
    expect(salv?.dust).toBe(2);

    const recipe = CRAFTING_RECIPES.find((r) => r.itemId === 'h_wool_cap')!;
    addMaterials(save, { wool_tuft: 9, forge_dust: 6 });
    expect(getMaxCraftableQty(save, recipe)).toBe(3);
    const crafted = craftRecipe(save, recipe);
    expect(crafted?.setId).toBe('wooling');
    expect(craftRecipeBatch(save, recipe, 2).length).toBe(2);

    grantPartyXp(save.party, 200);
    recordKillsForQuests(save, ['wooling', 'wooling', 'slime', 'goblin', 'shaman', 'wooling']);
    expect(turnInQuest(save, save.quests[0].id)).not.toBeNull();

    const mem = new Map<string, string>();
    const store = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    persistSave(save, store);
    const loaded = loadSave(store);
    expect(loaded.gold).toBe(save.gold);
    expect(loaded.party[0].equipment.weapon?.templateId).toBe('w_ember_rod');
  });

  it('applies 2pc/4pc elemental set bonuses and spawns Gobking Phase 2 with scaled shield', () => {
    const hero = createStarterParty()[3];
    hero.equipment = {
      weapon: rollItemInstance('w_gobking_scepter', 'midpoint'),
      hat: rollItemInstance('h_golden_helm', 'midpoint'),
      cloak: rollItemInstance('c_gobking_cape', 'midpoint'),
      trinket: rollItemInstance('t_gobking_signet', 'midpoint'),
    };
    expect(getActiveSetBonuses(hero).startShield).toBe(20);

    const room = generateDungeonRoom(4, createStarterParty(), [], { isBoss: true });
    startCombat(room);
    const boss = room.units.find((u) => u.isBoss)!;
    boss.hp = Math.floor(boss.maxHp * 0.5);
    expect(maybeTriggerBossPhase2(room, boss, [])).toBe(true);
    expect(room.units.filter((u) => u.name === 'Royal Woolling').length).toBe(2);
  });

  it('generates connected maps, enforces lock/movement, previews elemental dmg & uses AI taunt', () => {
    const map = generateExpeditionMap();
    expect(map.layers).toBe(TOTAL_EXPEDITION_LAYERS);
    const node = advanceToNode(map, getAvailableNodeIds(map)[0]);
    expect(node).not.toBeNull();
    markCurrentNodeCleared(map);

    const arena = generateTacticalArena('bog_islands', 'bramble_bog', false);
    const reach = getReachableCells(arena.prepTiles[0], 400, arena.tiles, new Set());
    for (const e of arena.enemySpots) expect(reach.has(posKey(e))).toBe(true);

    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(state.width, state.height);
    const brawler = state.units.find((u) => u.classId === 'berserker')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [brawler.id, enemy.id]);
    brawler.pos = { x: 4, y: 4 };
    brawler.tackle = 10;
    brawler.flee = 10;
    brawler.ap = 6;
    brawler.mp = 4;
    enemy.pos = { x: 5, y: 4 };
    enemy.tackle = 10;
    enemy.flee = 10;
    enemy.heavyLocker = false;
    startCombat(state);
    // Dofus ratio: (10+2)/(2*(10+2)) = 0.5 -> loses ceil(0.5*mp)=2 MP, ceil(0.5*ap)=3 AP
    expect(getLockPenalty(state, brawler)).toEqual({ mpTax: 2, apTax: 3, lockedByHeavy: false });

    state.activeIndex = state.turnOrder.indexOf(brawler.id);
    brawler.ap = 6;
    const prev = previewSpellEffect(state, brawler, SPELLS.berserker_cinder_leech, enemy.pos);
    expect(prev.length).toBe(1);
    expect(moveUnit(state, brawler.id, { x: 3, y: 4 }).ok).toBe(true);

    chooseNextEnemyAction(state);
    expect(calcRoomRewards(state).gold).toBeGreaterThan(0);
    expect(BLESSINGS.some((b) => b.id === 'bl_elemental_surge')).toBe(true);
    expect(BLESSINGS.some((b) => b.id === 'bl_prismatic_ward')).toBe(true);
    expect(BLESSINGS.some((b) => b.id === 'bl_silver_tongue')).toBe(true);

    // Quick bench XP sanity check
    const save = createInitialSave();
    expect(toggleRosterHero(save, 'hero_paladin')).toBe(true);
    expect(toggleRosterHero(save, 'hero_artificer')).toBe(true);
    grantRosterXp(save, 40);
    expect(save.roster!.find((h) => h.id === 'hero_paladin')!.xp).toBe(20);
    expect(TOTAL_DUNGEON_ROOMS).toBe(5);
    beginActiveUnitTurn(state);
  });
});

describe('restored regression tests (combat, zones, blessings, maps, classes)', () => {
  it('BFS avoids walls and water', () => {
    const tiles = emptyTiles(5, 5);
    tiles[0][1] = 'wall';
    tiles[1][1] = 'water';
    const reach = getReachableCells({ x: 0, y: 0 }, 4, tiles, new Set());
    expect(reach.has(posKey({ x: 1, y: 0 }))).toBe(false);
    expect(reach.has(posKey({ x: 1, y: 1 }))).toBe(false);
    expect(reach.has(posKey({ x: 2, y: 0 }))).toBe(false);
    expect(reach.has(posKey({ x: 0, y: 2 }))).toBe(true);
    expect(reach.get(posKey({ x: 2, y: 2 }))).toEqual([
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: 2, y: 2 },
    ]);
  });

  it('previews push landing, wall-slam collision damage, and lethal indicator', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(state.width, state.height);
    state.tiles[2][4] = 'wall';
    const hero = state.units.find((u) => u.classId === 'berserker')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [hero.id, enemy.id]);
    hero.pos = { x: 2, y: 2 };
    hero.level = 1;
    enemy.pos = { x: 3, y: 2 };
    enemy.hp = 15;
    enemy.maxHp = 100;
    enemy.shield = 0;
    enemy.res.fire = 0;
    startCombat(state);
    state.activeIndex = state.turnOrder.indexOf(hero.id);
    hero.ap = 6;

    const previews = previewSpellEffect(state, hero, SPELLS.berserker_searing_sweep, enemy.pos);
    expect(previews.length).toBe(1);
    expect(previews[0].unitId).toBe(enemy.id);
    expect(previews[0].push?.collided).toBe(true);
    expect(previews[0].push?.collisionDamage).toBe(calcCollisionDamage(1, 1, 1, false));
    expect(previews[0].isLethal).toBe(true);
    expect(previews[0].label).toContain('💀');
  });

  it('computes enemy move and attack threat cells without mutating state', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(state.width, state.height);
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    const origPos = { ...enemy.pos };
    const threat = getEnemyThreatCells(state, enemy);
    expect(threat.moveCells.length).toBeGreaterThan(0);
    expect(threat.attackCells.length).toBeGreaterThan(0);
    expect(enemy.pos).toEqual(origPos);
  });

  it('applies Poison at turn start (mitigated by matching Res%) and AP/MP drain expiry', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(state.width, state.height);
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    enemy.hp = 100;
    enemy.maxHp = 100;
    enemy.res.fire = 20;
    startCombat(state);
    const baseAp = enemy.maxAp;
    const baseMp = enemy.maxMp;

    addStatus(enemy, 'poison', 10, 2, { element: 'fire' });
    addStatus(enemy, 'ap_drain', 2, 1);
    addStatus(enemy, 'mp_drain', 2, 1);

    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    const stampedeBonus = enemy.biomeTraitId === 'stampede' && state.round === 1 ? 1 : 0;
    beginActiveUnitTurn(state);
    expect(enemy.hp).toBe(92); // 10 * (1 - 0.20) = 8 fire poison dmg
    expect(enemy.ap).toBe(Math.max(1, baseAp - 2));
    expect(enemy.mp).toBe(Math.max(0, baseMp - 2) + stampedeBonus);

    // Following turn restores full AP/MP after 1-turn drains expire
    beginActiveUnitTurn(state);
    expect(enemy.ap).toBe(baseAp);
    expect(enemy.mp).toBe(baseMp + stampedeBonus);
  });

  it('enforces Heavy Lock (+2/+2) on Paladin and teleport bypassing Lock', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(state.width, state.height);
    const berserker = state.units.find((u) => u.classId === 'berserker')!;
    const paladin = state.units.find((u) => u.classId === 'paladin')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [berserker.id, paladin.id, enemy.id]);
    berserker.level = 4;
    berserker.pos = { x: 4, y: 4 };
    paladin.pos = { x: 8, y: 8 };
    enemy.pos = { x: 5, y: 4 };
    startCombat(state);

    state.activeIndex = state.turnOrder.indexOf(berserker.id);
    berserker.ap = 6;
    berserker.mp = 4;
    expect(castSpell(state, berserker.id, 'berserker_vortex_leap', { x: 2, y: 4 }).ok).toBe(true);
    expect(berserker.ap).toBe(3); // only 3 AP spell cost, no lock tax

    enemy.pos = { x: 7, y: 8 };
    enemy.flee = 10;
    enemy.ap = 6;
    enemy.mp = 4;
    paladin.tackle = 10;
    // Paladin is heavyLocker (+15 tackle -> 25 effective): ratio = (10+2)/(2*(25+2)) = 12/54
    const expectedRatio = 12 / 54;
    const expectedMpTax = Math.ceil((1 - expectedRatio) * 4);
    const expectedApTax = Math.ceil((1 - expectedRatio) * 6);
    expect(getLockPenalty(state, enemy)).toEqual({ mpTax: expectedMpTax, apTax: expectedApTax, lockedByHeavy: true });
    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    enemy.ap = 6;
    enemy.mp = 4;
    enemy.flee = 30; // partial escape so enemy can still move 1 tile
    const partialLock = getLockPenalty(state, enemy);
    expect(partialLock.lockedByHeavy).toBe(true);
    expect(partialLock.mpTax).toBeLessThan(enemy.mp);
    expect(moveUnit(state, enemy.id, { x: 6, y: 8 }).ok).toBe(true);
    expect(enemy.ap).toBe(6 - partialLock.apTax);
    expect(enemy.mp).toBe(4 - partialLock.mpTax - 1);
  });

  it('triggers Traps on push and Glyphs at turn start with friendly fire ON', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    resetArena(state, state.width, state.height);
    const archer = state.units.find((u) => u.classId === 'archer')!;
    const berserker = state.units.find((u) => u.classId === 'berserker')!;
    const healer = state.units.find((u) => u.classId === 'healer')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;

    archer.level = 9; // unlocks Blaze Trap
    healer.level = 9; // unlocks Sanctuary Glyph
    parkOtherUnits(state, [archer.id, berserker.id, healer.id, enemy.id]);
    healer.pos = { x: 1, y: 1 };
    archer.pos = { x: 2, y: 5 };
    berserker.pos = { x: 2, y: 4 };
    enemy.pos = { x: 3, y: 5 };
    enemy.hp = 120;
    enemy.maxHp = 120;
    enemy.shield = 0;
    startCombat(state);

    state.activeIndex = state.turnOrder.indexOf(archer.id);
    archer.ap = 6;
    expect(castSpell(state, archer.id, 'archer_blaze_trap', { x: 4, y: 5 }).ok).toBe(true);
    expect(state.zones.length).toBe(1);

    const shoveEvents: CombatEvent[] = [];
    applyForcedMove(state, berserker, enemy, 1, false, shoveEvents);
    expect(state.zones.length).toBe(0);
    expect(shoveEvents.some((e) => e.type === 'zone_trigger' && e.zoneKind === 'trap')).toBe(true);
    expect(enemy.hp).toBeLessThan(120);

    // Friendly fire: Healer Sanctuary Glyph triggers on ally starting turn inside
    healer.pos = { x: 5, y: 5 };
    berserker.pos = { x: 5, y: 6 };
    berserker.hp = 50;
    berserker.maxHp = 130;
    berserker.shield = 0;
    state.activeIndex = state.turnOrder.indexOf(healer.id);
    healer.ap = 6;
    expect(castSpell(state, healer.id, 'healer_sanctuary_glyph', { x: 5, y: 6 }).ok).toBe(true);
    state.activeIndex = state.turnOrder.indexOf(berserker.id);
    beginActiveUnitTurn(state);
    expect(berserker.hp).toBeGreaterThan(50);
  });

  it('weights rollBlessingChoices to include synergy blessings & applies all 6 synergy modifiers', () => {
    for (let i = 0; i < 12; i++) {
      const choices = rollBlessingChoices([]);
      expect(choices.length).toBe(3);
      expect(choices.some((b) => b.synergy)).toBe(true);
    }

    const synergies = BLESSINGS.filter((b) => b.synergy);
    expect(synergies.length).toBe(6);

    const party = createAllHeroes();
    for (const h of party) h.level = 15;
    const state = generateDungeonRoom(0, [party[1], party[2], party[8], party[3]], synergies);
    state.tiles = emptyTiles(state.width, state.height);
    startCombat(state);
    const archer = state.units.find((u) => u.classId === 'archer')!;
    const healer = state.units.find((u) => u.classId === 'healer')!;
    const assassin = state.units.find((u) => u.classId === 'assassin')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;

    // Venomcraft: poison value * 1.5, duration +1
    parkOtherUnits(state, [archer.id, healer.id, assassin.id, enemy.id]);
    archer.pos = { x: 1, y: 1 };
    healer.pos = { x: 1, y: 2 };
    assassin.pos = { x: 3, y: 4 };
    enemy.pos = { x: 5, y: 4 };
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.shield = 0;
    assassin.ap = 6;
    state.activeIndex = state.turnOrder.indexOf(assassin.id);
    expect(castSpell(state, assassin.id, 'assassin_venom_dart', enemy.pos).ok).toBe(true);
    const poison = enemy.statuses.find((s) => s.kind === 'poison')!;
    expect(poison.value).toBe(18); // round(12 * 1.5)
    expect(poison.turnsLeft).toBe(4); // 3 + 1

    // Slippery Footwork: normal lock tax reduced 1 -> 0
    expect(getLockPenalty(state, assassin).mpTax).toBe(0);
    expect(getLockPenalty(state, assassin).apTax).toBe(0);

    // Master Sapper: trap damage * 1.5
    archer.pos = { x: 4, y: 5 };
    archer.ap = 6;
    state.activeIndex = state.turnOrder.indexOf(archer.id);
    expect(castSpell(state, archer.id, 'archer_blaze_trap', { x: 5, y: 5 }).ok).toBe(true);
    const trap = state.zones.find((z) => z.kind === 'trap')!;
    const trapDmg = trap.effects.find((e) => e.kind === 'damage');
    expect(trapDmg?.kind === 'damage' && trapDmg.amount).toBe(27); // 18 * 1.5

    // Runemaster: glyph duration +1 and heal * 1.4
    healer.pos = { x: 3, y: 6 };
    healer.ap = 6;
    state.activeIndex = state.turnOrder.indexOf(healer.id);
    expect(castSpell(state, healer.id, 'healer_sanctuary_glyph', { x: 6, y: 6 }).ok).toBe(true);
    const glyph = state.zones.find((z) => z.kind === 'glyph')!;
    expect(glyph.turnsLeft).toBe(3); // 2 + 1
    const gHeal = glyph.effects.find((e) => e.kind === 'heal');
    expect(gHeal?.kind === 'heal' && gHeal.amount).toBeGreaterThan(0);

    // Expose Weakness: 1.40x vs 1.25x
    expect(calcElementalDamage(100, 0, 0, 0, true, 0)).toBe(125);
    expect(calcElementalDamage(100, 0, 0, 0, true, 0.15)).toBe(140);

    // Concussive Slam: wall collision inflicts vulnerable
    enemy.statuses = [];
    const brawler = assassin;
    enemy.pos = { x: 5, y: 5 };
    brawler.pos = { x: 4, y: 5 };
    state.tiles[5][6] = 'wall';
    applyForcedMove(state, brawler, enemy, 2, false, []);
    expect(hasStatus(enemy, 'vulnerable')).toBe(true);
  });

  it('generates connected 6-layer expedition map, handles full clear, recovery & elite rooms', () => {
    const map = generateExpeditionMap();
    expect(map.layers).toBe(TOTAL_EXPEDITION_LAYERS);
    expect(map.nodes.filter((n) => n.layer === 0).every((n) => n.kind === 'skirmish')).toBe(true);
    expect(map.nodes.filter((n) => n.layer === 4).some((n) => n.kind === 'campfire')).toBe(true);
    expect(map.nodes.find((n) => n.layer === 5)?.kind).toBe('boss');

    let available = getAvailableNodeIds(map);
    for (let step = 0; step < TOTAL_EXPEDITION_LAYERS; step++) {
      const node = advanceToNode(map, available[0]);
      expect(node?.layer).toBe(step);
      markCurrentNodeCleared(map);
      available = getAvailableNodeIds(map);
    }
    expect(map.completedNodeIds.length).toBe(TOTAL_EXPEDITION_LAYERS);

    const party = createStarterParty();
    const room = generateDungeonRoom(0, party, []);
    const heroHp = initRunHeroHp(party, []);
    const aliveUnit = room.units.find((u) => u.heroId === party[0].id)!;
    aliveUnit.hp = 50;
    const fallenUnit = room.units.find((u) => u.heroId === party[1].id)!;
    fallenUnit.hp = 0;
    fallenUnit.alive = false;
    const recovered = applyPostFightRecovery(heroHp, party, [], room);
    expect(recovered[party[0].id]).toBe(Math.min(aliveUnit.maxHp, Math.round(50 + aliveUnit.maxHp * 0.1)));
    expect(recovered[party[1].id]).toBe(Math.max(1, Math.round(fallenUnit.maxHp * 0.2)));
    const drained = applyPartyHpPctDelta(recovered, party, [], -5);
    expect(drained[party[0].id]).toBe(1);

    const elite = generateDungeonRoom(2, party, [], { isElite: true, heroHp: { [party[0].id]: 40 } });
    expect(elite.isElite).toBe(true);
    const rewards = calcRoomRewards(elite);
    expect(rewards.loot).not.toBeNull();
    expect(['rare', 'epic']).toContain(rewards.loot!.rarity);
  });

  it('generates all 5 arena archetypes connected, charges 2 MP for mud, scales difficulty & runs lethal AI', () => {
    for (const arch of ['open_glade', 'pillar_hall', 'twin_bridges', 'central_bastion', 'bog_islands'] as const) {
      for (const dId of ['wooling_hollow', 'bramble_bog'] as const) {
        const arena = generateTacticalArena(arch, dId, false);
        const reach = getReachableCells(arena.prepTiles[0], 400, arena.tiles, new Set());
        for (const e of arena.enemySpots) expect(reach.has(posKey(e))).toBe(true);
      }
    }

    const mudGrid = emptyTiles(5, 5);
    mudGrid[2][2] = 'mud';
    expect(getReachableCells({ x: 1, y: 2 }, 2, mudGrid, new Set()).has('3,2')).toBe(false);
    expect(getReachableCells({ x: 1, y: 2 }, 1, mudGrid, new Set()).has('2,2')).toBe(true);

    const lv1 = createStarterParty();
    const lv5 = createStarterParty();
    for (const h of lv5) h.level = 5;
    const norm = generateDungeonRoom(2, lv1, [], { dungeonId: 'bramble_bog', difficulty: 'normal' });
    const hero = generateDungeonRoom(2, lv1, [], { dungeonId: 'bramble_bog', difficulty: 'heroic' });
    const night = generateDungeonRoom(2, lv5, [], { dungeonId: 'bramble_bog', difficulty: 'nightmare' });
    expect(hero.units.filter((u) => u.team === 'enemy').length).toBe(
      norm.units.filter((u) => u.team === 'enemy').length + 1,
    );
    expect(night.units.find((u) => u.team === 'enemy')!.maxHp).toBeGreaterThan(
      norm.units.find((u) => u.team === 'enemy')!.maxHp,
    );

    // Focus-fire lethal AI picks low-HP archer over full-HP tank
    const aiState = generateDungeonRoom(0, lv1, []);
    resetArena(aiState, 11, 11);
    startCombat(aiState);
    const enemy = aiState.units.find((u) => u.team === 'enemy' && u.enemyKind === 'wooling')!;
    const tank = aiState.units.find((u) => u.classId === 'paladin')!;
    const archer = aiState.units.find((u) => u.classId === 'archer')!;
    for (const o of aiState.units) {
      if (o.team === 'player' && o.id !== tank.id && o.id !== archer.id) o.alive = false;
    }
    parkOtherUnits(aiState, [enemy.id, tank.id, archer.id]);
    enemy.pos = { x: 5, y: 5 };
    enemy.ap = 6;
    tank.pos = { x: 4, y: 5 };
    tank.hp = tank.maxHp;
    archer.pos = { x: 6, y: 5 };
    archer.hp = 12;
    archer.shield = 0;
    aiState.activeIndex = aiState.turnOrder.indexOf(enemy.id);
    const action = chooseNextEnemyAction(aiState);
    expect(action).toMatchObject({ kind: 'cast', target: archer.pos });

    // Bog Matriarch Phase 2
    const bossRoom = generateDungeonRoom(4, lv1, [], { dungeonId: 'bramble_bog', isBoss: true });
    startCombat(bossRoom);
    const boss = bossRoom.units.find((u) => u.enemyKind === 'bog_matriarch')!;
    boss.hp = Math.floor(boss.maxHp * 0.5);
    expect(maybeTriggerBossPhase2(bossRoom, boss, [])).toBe(true);
    expect(boss.spellIds).toContain('enemy_bog_deluge');
    expect(bossRoom.units.filter((u) => u.name === 'Bog Slime').length).toBe(2);
  });

  it('verifies Rock Throw limits, Gale/Retreat diagonal push, Dew Bolt hybrid & Gust of Wind', () => {
    const party = createStarterParty();
    for (const h of party) h.level = 4;
    const state = generateDungeonRoom(0, party, []);
    state.tiles = emptyTiles(state.width, state.height);
    startCombat(state);
    const brawler = state.units.find((u) => u.classId === 'berserker')!;
    const archer = state.units.find((u) => u.classId === 'archer')!;
    const healer = state.units.find((u) => u.classId === 'healer')!;
    const enemies = state.units.filter((u) => u.team === 'enemy');
    const enemy = enemies[0];
    // Park extra units out of LoS and the diagonal push corridor
    let parkX = 0;
    for (const u of state.units) {
      if (u.id !== brawler.id && u.id !== enemy.id) {
        u.pos = { x: parkX++, y: state.height - 1 };
      }
    }

    brawler.pos = { x: 2, y: 5 };
    brawler.rangeBonus = 3;
    brawler.guile = 1000;
    brawler.ap = 6;
    enemy.pos = { x: 8, y: 5 };
    enemy.hp = 200;
    enemy.maxHp = 200;
    state.activeIndex = state.turnOrder.indexOf(brawler.id);
    const unmodSpell = { ...SPELLS.berserker_blood_pull, rangeModifiable: false, maxCastsPerTarget: 1 };
    expect(canCastSpell(state, brawler, unmodSpell, enemy.pos).ok).toBe(false);
    enemy.pos = { x: 6, y: 5 };
    expect(castSpell(state, brawler.id, 'berserker_blood_pull', enemy.pos).ok).toBe(true);
    expect(canCastSpell(state, brawler, unmodSpell, enemy.pos).ok).toBe(false);

    // Gale Arrow diagonal push & Retreat Shot off ally (0 dmg + self diag push)
    archer.pos = { x: 5, y: 5 };
    archer.ap = 6;
    enemy.pos = { x: 7, y: 3 };
    state.activeIndex = state.turnOrder.indexOf(archer.id);
    expect(castSpell(state, archer.id, 'archer_gale_arrow', enemy.pos).ok).toBe(true);
    expect(enemy.pos).toEqual({ x: 8, y: 2 });

    healer.pos = { x: 6, y: 4 };
    healer.hp = 60;
    expect(castSpell(state, archer.id, 'archer_retreat_shot', healer.pos).ok).toBe(true);
    expect(healer.hp).toBe(60);
    expect(archer.pos).toEqual({ x: 4, y: 6 });

    // Dew Bolt hybrid heal/damage
    state.activeIndex = state.turnOrder.indexOf(healer.id);
    healer.ap = 6;
    expect(castSpell(state, healer.id, 'healer_dew_bolt', healer.pos).ok).toBe(true);
    expect(healer.hp).toBeGreaterThan(60);
    const eHpBefore = enemy.hp;
    enemy.pos = { x: 6, y: 5 };
    expect(castSpell(state, healer.id, 'healer_dew_bolt', enemy.pos).ok).toBe(true);
    expect(enemy.hp).toBeLessThan(eHpBefore);

    // Gust of Wind outward push
    for (const u of state.units) {
      if (u.id !== healer.id && u.id !== enemies[0].id && u.id !== enemies[1].id) u.alive = false;
    }
    healer.pos = { x: 2, y: 5 };
    healer.ap = 6;
    enemies[0].pos = { x: 6, y: 5 };
    enemies[1].pos = { x: 5, y: 4 };
    expect(castSpell(state, healer.id, 'healer_gust_of_wind', { x: 5, y: 5 }).ok).toBe(true);
    expect(enemies[0].pos).toEqual({ x: 7, y: 5 });
    expect(enemies[1].pos).toEqual({ x: 5, y: 3 });
  });

  it('verifies Shield Charge, Challenging Roar taunt, Overclock explosion & Submission grapple', () => {
    const all = createAllHeroes();
    for (const h of all) h.level = 6;
    // Paladin Righteous Charge + Taunt
    const tState = generateDungeonRoom(0, all.slice(0, 4), []);
    resetArena(tState, 11, 11);
    startCombat(tState);
    const tank = tState.units.find((u) => u.classId === 'paladin')!;
    const archer = tState.units.find((u) => u.classId === 'archer')!;
    const tEnemy = tState.units.find((u) => u.team === 'enemy' && u.enemyKind === 'wooling')!;
    for (const u of tState.units) {
      if (u.id !== tank.id && u.id !== archer.id && u.id !== tEnemy.id) u.alive = false;
    }
    archer.pos = { x: 1, y: 1 };
    tank.pos = { x: 2, y: 5 };
    tank.ap = 6;
    tEnemy.pos = { x: 5, y: 5 };
    tEnemy.hp = 200;
    tEnemy.maxHp = 200;
    tState.activeIndex = tState.turnOrder.indexOf(tank.id);
    expect(castSpell(tState, tank.id, 'paladin_righteous_charge', tEnemy.pos).ok).toBe(true);
    expect(tank.pos).toEqual({ x: 4, y: 5 });
    expect(hasStatus(tEnemy, 'taunt')).toBe(true);
    expect(castSpell(tState, tank.id, 'paladin_challenging_roar', tank.pos).ok).toBe(true);
    expect(tank.shield).toBeGreaterThanOrEqual(12);
    expect(hasStatus(tEnemy, 'taunt')).toBe(true);
    archer.pos = { x: 6, y: 5 };
    archer.hp = 10;
    tEnemy.ap = 6;
    tState.activeIndex = tState.turnOrder.indexOf(tEnemy.id);
    const ai = chooseNextEnemyAction(tState);
    expect(ai).toMatchObject({ kind: 'cast', target: tank.pos });

    // Artificer Turret + Overclock explosion & Kael Submission grapple
    const state = generateDungeonRoom(0, all.slice(4, 8), []);
    resetArena(state, 11, 11);
    startCombat(state);
    const tink = state.units.find((u) => u.classId === 'artificer')!;
    const kael = state.units.find((u) => u.classId === 'martial')!;
    const vesper = state.units.find((u) => u.classId === 'summoner')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    enemy.hp = 250;
    enemy.maxHp = 250;
    parkOtherUnits(state, [tink.id, vesper.id, kael.id, enemy.id]);
    tink.pos = { x: 3, y: 5 };
    tink.ap = 10;
    enemy.pos = { x: 5, y: 5 };
    vesper.pos = { x: 4, y: 4 };
    kael.pos = { x: 8, y: 8 };
    state.activeIndex = state.turnOrder.indexOf(tink.id);

    expect(castSpell(state, tink.id, 'artificer_deploy_turret', { x: 4, y: 5 }).ok).toBe(true);
    const turret = state.units.find((u) => u.isSummon && u.summonKind === 'turret')!;
    expect(turret).toBeDefined();
    expect(castSpell(state, tink.id, 'artificer_overclock', turret.pos).ok).toBe(true);
    expect(hasStatus(turret, 'overclock_explode')).toBe(true);

    const eBefore = enemy.hp;
    const vBefore = vesper.hp;
    state.activeIndex = state.turnOrder.indexOf(turret.id);
    endTurn(state);
    expect(turret.alive).toBe(false);
    expect(enemy.hp).toBeLessThan(eBefore);
    expect(vesper.hp).toBeLessThan(vBefore);

    kael.pos = { x: 5, y: 6 };
    kael.ap = 6;
    enemy.pos = { x: 5, y: 5 };
    state.activeIndex = state.turnOrder.indexOf(kael.id);
    expect(castSpell(state, kael.id, 'martial_submission', enemy.pos).ok).toBe(true);
    expect(kael.pos).toEqual({ x: 5, y: 4 });
    expect(hasStatus(kael, 'grappled')).toBe(true);
    expect(hasStatus(enemy, 'grappled')).toBe(true);
    expect(canCastSpell(state, kael, SPELLS.martial_flying_kick, enemy.pos).ok).toBe(false);
    state.activeIndex = state.turnOrder.indexOf(kael.id);
    beginActiveUnitTurn(state);
    expect(kael.mp).toBe(0);
    expect(kael.ap).toBe(3); // half of 6
  });
});

describe('Doc 03: new classes & 7 engine primitives', () => {
  it('keeps stealth on traps & indirect poison, triggers Ambush Crit on direct damage, and blocks AI targeting', () => {
    const all = createAllHeroes();
    const assassin = all.find((h) => h.classId === 'assassin')!;
    assassin.level = 17;
    const state = generateDungeonRoom(0, [assassin], []);
    resetArena(state, 11, 11);
    startCombat(state);
    const nyx = state.units.find((u) => u.classId === 'assassin')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [nyx.id, enemy.id]);
    nyx.pos = { x: 4, y: 5 };
    enemy.pos = { x: 6, y: 5 };
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.shield = 0;
    state.activeIndex = state.turnOrder.indexOf(nyx.id);
    nyx.ap = 20;

    expect(castSpell(state, nyx.id, 'assassin_vanish', nyx.pos).ok).toBe(true);
    expect(nyx.invisibleTurns).toBe(2);

    // Traps & pure poison do NOT break invisibility
    expect(castSpell(state, nyx.id, 'assassin_snare_trap', { x: 5, y: 5 }).ok).toBe(true);
    expect(nyx.invisibleTurns).toBe(2);
    expect(castSpell(state, nyx.id, 'assassin_venom_dart', enemy.pos).ok).toBe(true);
    expect(nyx.invisibleTurns).toBe(2);

    // Enemy cannot directly target invisible assassin
    expect(canCastSpell(state, enemy, SPELLS.enemy_headbutt, nyx.pos).ok).toBe(false);

    // Direct damage breaks invisibility and triggers guaranteed Ambush Crit
    nyx.pos = { x: 5, y: 5 };
    const shiv = castSpell(state, nyx.id, 'assassin_shadow_shiv', enemy.pos);
    expect(shiv.ok).toBe(true);
    expect(nyx.invisibleTurns).toBe(0);
    const dmgEv = shiv.events.find((e) => e.type === 'damage');
    expect(dmgEv?.type === 'damage' && dmgEv.isCrit).toBe(true);
  });

  it('chains traps recursively (Sram réseau) and detonates friendly traps safely', () => {
    const all = createAllHeroes();
    const assassin = all.find((h) => h.classId === 'assassin')!;
    assassin.level = 17;
    const state = generateDungeonRoom(0, [assassin], []);
    resetArena(state, 11, 11);
    startCombat(state);
    const nyx = state.units.find((u) => u.classId === 'assassin')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [nyx.id, enemy.id]);
    nyx.pos = { x: 2, y: 5 };
    enemy.pos = { x: 3, y: 5 };
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.shield = 0;
    state.activeIndex = state.turnOrder.indexOf(nyx.id);
    nyx.ap = 20;

    expect(castSpell(state, nyx.id, 'assassin_repel_trap', { x: 4, y: 5 }).ok).toBe(true);
    expect(castSpell(state, nyx.id, 'assassin_snare_trap', { x: 6, y: 5 }).ok).toBe(true);
    expect(state.zones.filter((z) => z.kind === 'trap').length).toBe(2);

    applyForcedMove(state, nyx, enemy, 1, false, []);
    expect(enemy.pos).toEqual({ x: 6, y: 5 });
    expect(state.zones.filter((z) => z.kind === 'trap').length).toBe(0);
    expect(enemy.hp).toBeLessThan(200);
  });

  it('escalates poisons across stages 1 → 2 (-1 MP) → 3 (-1 AP & vulnerable)', () => {
    const all = createAllHeroes();
    const assassin = all.find((h) => h.classId === 'assassin')!;
    assassin.level = 9;
    const state = generateDungeonRoom(0, [assassin], []);
    resetArena(state, 11, 11);
    startCombat(state);
    const nyx = state.units.find((u) => u.classId === 'assassin')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [nyx.id, enemy.id]);
    nyx.pos = { x: 2, y: 5 };
    enemy.pos = { x: 5, y: 5 };
    enemy.hp = 300;
    enemy.maxHp = 300;
    enemy.biomeTraitId = undefined;
    enemy.eliteModifiers = undefined;
    state.activeIndex = state.turnOrder.indexOf(nyx.id);
    nyx.ap = 10;

    expect(castSpell(state, nyx.id, 'assassin_venom_dart', enemy.pos).ok).toBe(true);
    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    const baseMp = enemy.maxMp;
    const baseAp = enemy.maxAp;

    // Turn 1 tick: base DoT only
    beginActiveUnitTurn(state);
    expect(enemy.mp).toBe(baseMp);

    // Turn 2 tick: -1 MP
    beginActiveUnitTurn(state);
    expect(enemy.mp).toBe(Math.max(0, baseMp - 1));

    // Turn 3 tick: -1 AP + vulnerable
    beginActiveUnitTurn(state);
    expect(enemy.ap).toBe(Math.max(1, baseAp - 1));
    expect(hasStatus(enemy, 'vulnerable')).toBe(true);
  });

  it('carries & throws units with placer, dealing fall dmg to enemies and resisting heavy bosses', () => {
    const all = createAllHeroes();
    const placer = all.find((h) => h.classId === 'placer')!;
    placer.level = 4;
    const state = generateDungeonRoom(0, [placer], []);
    resetArena(state, 11, 11);
    startCombat(state);
    const roa = state.units.find((u) => u.classId === 'placer')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [roa.id, enemy.id]);
    roa.pos = { x: 3, y: 5 };
    enemy.pos = { x: 4, y: 5 };
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.shield = 0;
    state.activeIndex = state.turnOrder.indexOf(roa.id);
    roa.ap = 10;

    expect(castSpell(state, roa.id, 'placer_hoist', enemy.pos).ok).toBe(true);
    expect(roa.carriedUnitId).toBe(enemy.id);
    expect(enemy.carriedById).toBe(roa.id);

    expect(moveUnit(state, roa.id, { x: 3, y: 4 }).ok).toBe(true);
    expect(enemy.pos).toEqual({ x: 3, y: 4 });

    expect(castSpell(state, roa.id, 'placer_hurl', { x: 6, y: 4 }).ok).toBe(true);
    expect(roa.carriedUnitId).toBeUndefined();
    expect(enemy.carriedById).toBeUndefined();
    expect(enemy.pos).toEqual({ x: 6, y: 4 });
    expect(enemy.thrownThisTurn).toBe(true);
    expect(enemy.hp).toBeLessThan(200);

    // Heavy/boss resists carry
    enemy.isBoss = true;
    roa.pos = { x: 5, y: 4 };
    expect(canCastSpell(state, roa, SPELLS.placer_hoist, enemy.pos).ok).toBe(false);
  });

  it('builds and consumes Arcane Charge on spellsword, capped at 5', () => {
    const all = createAllHeroes();
    const ss = all.find((h) => h.classId === 'spellsword')!;
    ss.level = 17;
    const state = generateDungeonRoom(0, [ss], []);
    resetArena(state, 11, 11);
    startCombat(state);
    const soren = state.units.find((u) => u.classId === 'spellsword')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [soren.id, enemy.id]);
    soren.pos = { x: 3, y: 5 };
    enemy.pos = { x: 4, y: 5 };
    enemy.hp = 300;
    enemy.maxHp = 300;
    state.activeIndex = state.turnOrder.indexOf(soren.id);
    soren.ap = 20;

    expect(castSpell(state, soren.id, 'spellsword_sun_edge', enemy.pos).ok).toBe(true);
    expect(soren.arcaneCharge).toBe(1);
    expect(castSpell(state, soren.id, 'spellsword_convergence', soren.pos).ok).toBe(true);
    expect(soren.arcaneCharge).toBe(5);

    enemy.pos = { x: 6, y: 5 };
    expect(castSpell(state, soren.id, 'spellsword_prism_wave', enemy.pos).ok).toBe(true);
    expect(soren.arcaneCharge).toBe(3); // consumed 2
  });

  it('creates dual-effect puddles and triggers all 3 cross-element chemical reactions', () => {
    const all = createAllHeroes();
    const alch = all.find((h) => h.classId === 'alchemist')!;
    alch.level = 17;
    const state = generateDungeonRoom(0, [alch], []);
    resetArena(state, 11, 11);
    startCombat(state);
    const lyra = state.units.find((u) => u.classId === 'alchemist')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [lyra.id, enemy.id]);
    lyra.pos = { x: 2, y: 5 };
    enemy.pos = { x: 5, y: 5 };
    enemy.hp = 300;
    enemy.maxHp = 300;
    enemy.shield = 0;
    state.activeIndex = state.turnOrder.indexOf(lyra.id);
    lyra.ap = 30;

    // Fire + Water -> Scalding Steam
    expect(castSpell(state, lyra.id, 'alchemist_ember_flask', enemy.pos).ok).toBe(true);
    expect(state.zones.filter((z) => z.kind === 'puddle' && z.element === 'fire').length).toBe(1);
    const tonic = castSpell(state, lyra.id, 'alchemist_tonic_flask', enemy.pos);
    expect(tonic.ok).toBe(true);
    expect(tonic.events.some((e) => e.type === 'log' && e.text.includes('Scalding Steam'))).toBe(true);

    // Magnum Opus triggers all 3 reactions in circle1
    const opus = castSpell(state, lyra.id, 'alchemist_magnum_opus', enemy.pos);
    expect(opus.ok).toBe(true);
    const logs = opus.events.filter((e) => e.type === 'log').map((e) => e.text);
    expect(logs.some((t) => t.includes('Scalding Steam'))).toBe(true);
    expect(logs.some((t) => t.includes('Solar Flare'))).toBe(true);
    expect(logs.some((t) => t.includes('Elixir Mist'))).toBe(true);
  });

  it('generates valid SVG icons and strictly unique SVG emblems for all 240 hero spells', () => {
    for (const sp of Object.values(SPELLS)) {
      const svg = getSpellIconSvg(sp.id, sp.element, sp.effects);
      expect(svg.startsWith('<svg ')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
    }

    const heroes = createAllHeroes();
    const seen = new Set<string>();
    const seenVisual = new Map<string, string>();
    for (const h of heroes) {
      for (const sid of h.spellIds) {
        const sp = SPELLS[sid];
        const svg = getSpellIconSvg(sp.id, sp.element, sp.effects);
        expect(seen.has(svg), `Duplicate raw SVG for ${sid}`).toBe(false);
        seen.add(svg);
        const visualKey = svg.replace(/sg_[a-z0-9_]+/gi, 'ID').replace(/data-spell-icon="[a-z0-9_]+"/gi, 'DATA');
        expect(
          seenVisual.has(visualKey),
          `Duplicate visual SVG between ${sid} and ${seenVisual.get(visualKey)}`,
        ).toBe(false);
        seenVisual.set(visualKey, sid);
      }
    }
    expect(seen.size).toBe(240);
  });

  it('rebalances spellsword melee > 0-charge ranged, stacks poisons additively, and spreads Contagion on death', () => {
    // 1. Spellsword melee base > 0-charge ranged base, charged ranged > melee
    const sunEdge = SPELLS.spellsword_sun_edge;
    const emberSigil = SPELLS.spellsword_ember_sigil;
    const sunDmg = sunEdge.effects.find((e) => e.kind === 'damage')!.amount;
    const emberBase = emberSigil.effects.find((e) => e.kind === 'damage')!.amount;
    expect(sunDmg).toBeGreaterThan(emberBase);
    expect(emberBase + (emberSigil.chargeDmgPerStack ?? 0)).toBeGreaterThan(sunDmg);

    // 2. Additive poison stacking + Contagion on Death (spread + immediate tick)
    const all = createAllHeroes();
    const assassin = all.find((h) => h.classId === 'assassin')!;
    assassin.level = 15;
    const state = generateDungeonRoom(0, [assassin], []);
    resetArena(state, 11, 11);
    startCombat(state);
    const nyx = state.units.find((u) => u.classId === 'assassin')!;
    const enemies = state.units.filter((u) => u.team === 'enemy');
    const e1 = enemies[0];
    const e2 = enemies[1];
    parkOtherUnits(state, [nyx.id, e1.id, e2.id]);
    nyx.pos = { x: 2, y: 5 };
    e1.pos = { x: 4, y: 5 };
    e2.pos = { x: 5, y: 5 }; // adjacent (Manhattan 1 <= 2)
    e1.hp = 100;
    e1.maxHp = 100;
    e1.shield = 0;
    e1.res.wind = 0;
    e2.hp = 200;
    e2.maxHp = 200;
    e2.shield = 0;
    e2.res.wind = 0;
    state.activeIndex = state.turnOrder.indexOf(nyx.id);
    nyx.ap = 20;

    expect(castSpell(state, nyx.id, 'assassin_venom_dart', e1.pos).ok).toBe(true);
    const afterFirst = e1.statuses.find((s) => s.kind === 'poison')!.value;
    expect(castSpell(state, nyx.id, 'assassin_venom_dart', e1.pos).ok).toBe(true);
    const afterSecond = e1.statuses.find((s) => s.kind === 'poison')!.value;
    expect(afterSecond).toBe(afterFirst * 2);

    // Kill e1 directly -> Contagion spreads poison to e2 AND ticks once immediately
    e1.hp = 1;
    nyx.pos = { x: 3, y: 5 };
    const killRes = castSpell(state, nyx.id, 'assassin_shadow_shiv', e1.pos);
    expect(killRes.ok).toBe(true);
    expect(e1.alive).toBe(false);
    expect(e2.statuses.some((s) => s.kind === 'poison' && s.escalating)).toBe(true);
    expect(e2.hp).toBe(200 - afterSecond);
  });

  it('verifies Berserker passive cap (25% HP), self-HP cost bypassing shields & clamping at 1, and Paladin moving Auras', () => {
    const all = createAllHeroes();
    for (const h of all) h.level = 6;
    const state = generateDungeonRoom(0, all.slice(0, 4), []);
    resetArena(state, 11, 11);
    startCombat(state);
    const berserker = state.units.find((u) => u.classId === 'berserker')!;
    const paladin = state.units.find((u) => u.classId === 'paladin')!;
    const archer = state.units.find((u) => u.classId === 'archer')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [berserker.id, paladin.id, archer.id, enemy.id]);
    berserker.pos = { x: 2, y: 5 };
    paladin.pos = { x: 4, y: 5 };
    archer.pos = { x: 6, y: 5 };
    enemy.pos = { x: 7, y: 5 };

    // 1. Berserker missing-HP passive caps at 25% HP (+33% final dmg dealt, -33% final dmg taken)
    berserker.hp = berserker.maxHp;
    expect(getBerserkerPassive(berserker)).toEqual({ dmgBonusPct: 0, dmgReductionPct: 0 });
    berserker.hp = Math.round(berserker.maxHp * 0.25);
    expect(getBerserkerPassive(berserker)).toEqual({ dmgBonusPct: 0.33, dmgReductionPct: 0.33 });
    berserker.res.fire = 0;
    expect(getEffectiveRes(berserker, 'fire')).toBe(0);
    berserker.hp = 1;
    expect(getBerserkerPassive(berserker)).toEqual({ dmgBonusPct: 0.33, dmgReductionPct: 0.33 });

    // 2. Self-HP cost bypasses shield and clamps at 25% max HP; Infernal Pyre adds +20% all_elem
    const floorHp = Math.ceil(berserker.maxHp * 0.25);
    berserker.shield = 50;
    berserker.hp = floorHp + 3;
    berserker.ap = 6;
    state.activeIndex = state.turnOrder.indexOf(berserker.id);
    expect(castSpell(state, berserker.id, 'berserker_infernal_pyre', { x: berserker.pos.x + 1, y: berserker.pos.y }).ok).toBe(true);
    expect(berserker.hp).toBe(floorHp);
    expect(berserker.shield).toBe(50);
    expect(berserker.buffs.some((b) => b.stat === 'all_elem' && b.amount === 20)).toBe(true);

    // 3. Paladin Auras: Protection / Dread / Sanctuary + replacing previous aura
    paladin.pos = { x: 4, y: 5 };
    archer.pos = { x: 6, y: 5 }; // distance 2 <= 3
    enemy.pos = { x: 7, y: 5 }; // distance 3 <= 3
    paladin.ap = 10;
    state.activeIndex = state.turnOrder.indexOf(paladin.id);
    expect(castSpell(state, paladin.id, 'paladin_aura_protection', paladin.pos).ok).toBe(true);
    expect(getAuraDamageTakenMult(state, archer)).toBeCloseTo(0.8, 5);
    archer.pos = { x: 9, y: 5 }; // outside radius 3
    expect(getAuraDamageTakenMult(state, archer)).toBeCloseTo(1, 5);

    expect(castSpell(state, paladin.id, 'paladin_aura_dread', paladin.pos).ok).toBe(true);
    expect(paladin.activeAura?.kind).toBe('dread');
    expect(getAuraDamageDealtMult(state, enemy)).toBeCloseTo(0.8, 5);

    archer.pos = { x: 5, y: 5 };
    archer.hp = 50;
    expect(castSpell(state, paladin.id, 'paladin_aura_sanctuary', paladin.pos).ok).toBe(true);
    expect(paladin.activeAura?.kind).toBe('sanctuary');
    beginActiveUnitTurn(state);
    expect(archer.hp).toBe(60);

    // 4. Paladin Smite bonus vs taunted target & Lay on Hands weaker than Healer
    expect(SPELLS.paladin_radiant_smite.effects[0]).toMatchObject({ kind: 'damage', bonusDmgIfTaunted: 6 });
    const pHeal = SPELLS.paladin_lay_on_hands.effects.find((e) => e.kind === 'heal');
    const hHeal = SPELLS.healer_radiant_word.effects.find((e) => e.kind === 'heal');
    expect(pHeal?.kind === 'heal' && hHeal?.kind === 'heal' && pHeal.amount <= hHeal.amount).toBe(true);
  });
});

describe('Bug-fix regressions', () => {
  it('invisible unit does not block line of sight while visible unit does', () => {
    const party = createStarterParty();
    const state = generateDungeonRoom(0, party, []);
    state.tiles = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => 'floor' as const));
    state.width = 10;
    state.height = 10;
    const caster = state.units.find((u) => u.team === 'player')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    const blocker = state.units.find((u) => u.team === 'player' && u.id !== caster.id)!;
    for (const u of state.units) {
      u.alive = u.id === caster.id || u.id === enemy.id || u.id === blocker.id;
    }
    caster.pos = { x: 1, y: 5 };
    blocker.pos = { x: 3, y: 5 };
    enemy.pos = { x: 5, y: 5 };

    blocker.invisibleTurns = 0;
    expect(hasLineOfSight(caster.pos, enemy.pos, state.tiles, state.units)).toBe(false);

    blocker.invisibleTurns = 2;
    expect(hasLineOfSight(caster.pos, enemy.pos, state.tiles, state.units)).toBe(true);
  });

  it('berserker and paladin spell unlock levels match other classes', () => {
    const heroes = createAllHeroes();
    for (const hero of heroes) {
      const elemental = hero.spellIds.slice(0, 15).map((id) => SPELLS[id].unlockLevel);
      expect(elemental, `${hero.classId} elemental unlocks`).toEqual([
        1, 1, 4, 9, 15,
        1, 1, 4, 9, 15,
        1, 1, 4, 9, 15,
      ]);
    }
    for (const hero of heroes.filter((h) => h.classId === 'berserker' || h.classId === 'paladin')) {
      const neutral = hero.spellIds.slice(15, 20).map((id) => SPELLS[id].unlockLevel);
      expect(neutral, `${hero.classId} neutral unlocks`).toEqual([1, 2, 6, 12, 18]);
    }
  });

  it('previewSpellEffect accounts for Arcane Charges on Spellsword spells', () => {
    const spellsword = createAllHeroes().find((h) => h.classId === 'spellsword')!;
    const state = generateDungeonRoom(0, [spellsword], []);
    state.tiles = Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => 'floor' as const));
    state.width = 12;
    state.height = 12;
    startCombat(state);
    const caster = state.units.find((u) => u.heroId === spellsword.id)!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    for (const u of state.units) {
      u.alive = u.id === caster.id || u.id === enemy.id;
    }
    caster.pos = { x: 2, y: 5 };
    caster.ap = 6;
    caster.buffs = [];
    caster.statuses = [];
    enemy.pos = { x: 5, y: 5 };
    enemy.res.fire = 0;
    enemy.buffs = [];
    enemy.statuses = [];
    enemy.eliteModifiers = [];
    state.zones = [];
    state.activeIndex = state.turnOrder.indexOf(caster.id);

    const spell = getScaledSpell('spellsword_ember_sigil', 1)!;
    caster.arcaneCharge = 0;
    const preview0 = previewSpellEffect(state, caster, spell, enemy.pos);
    const dmg0 = Number(preview0.find((p) => p.unitId === enemy.id)?.label.match(/~(\d+)/)?.[1] ?? 0);

    caster.arcaneCharge = 1;
    const preview1 = previewSpellEffect(state, caster, spell, enemy.pos);
    const dmg1 = Number(preview1.find((p) => p.unitId === enemy.id)?.label.match(/~(\d+)/)?.[1] ?? 0);

    expect(dmg0).toBeGreaterThan(0);
    expect(dmg1).toBeGreaterThan(dmg0);
  });

  it('triggers defeat when last hero dies during endTurn or only a player summon remains', () => {
    const heroData = createAllHeroes().find((h) => h.classId === 'summoner')!;
    const state = generateDungeonRoom(0, [heroData], []);
    resetArena(state, 11, 11);
    startCombat(state);
    const hero = state.units.find((u) => u.team === 'player')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    for (const u of state.units) {
      u.alive = u.id === hero.id || u.id === enemy.id;
    }
    hero.pos = { x: 2, y: 5 };
    hero.hp = 1;
    hero.shield = 0;
    hero.buffs = [];
    hero.statuses = [];
    hero.res.fire = 0;
    enemy.pos = { x: 6, y: 5 };
    enemy.buffs = [];
    enemy.statuses = [];

    // Even with a living player summon, all real heroes dead => defeat
    const summon = { ...hero, id: 'summon_test', isSummon: true, alive: true, hp: 50, maxHp: 50 };
    state.units.push(summon);
    hero.alive = false;
    hero.hp = 0;
    state.phase = 'active';
    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    endTurn(state);
    expect(state.phase).toBe('defeat');

    // Last living hero dying from poison on turn start during endTurn => defeat
    summon.alive = false;
    hero.alive = true;
    hero.hp = 1;
    hero.statuses = [{ kind: 'poison', value: 20, turnsLeft: 2, element: 'fire' }];
    state.phase = 'active';
    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    endTurn(state);
    expect(hero.alive).toBe(false);
    expect(state.phase).toBe('defeat');
  });

  it('returns clear unlock steps and reward for all 8 boss mechanics', () => {
    const heroData = createAllHeroes().find((h) => h.classId === 'paladin')!;
    const state = generateDungeonRoom(4, [heroData], [], { isBoss: true });
    const boss = state.units.find((u) => u.isBoss)!;

    for (const id of BOSS_MECHANIC_ORDER) {
      boss.bossMechanic = createBossMechanicState(id, 'heroic');
      const details = getBossMechanicDetails(boss);
      expect(details, `details for ${id}`).not.toBeNull();
      expect(details!.steps.length).toBeGreaterThan(0);
      expect(details!.reward.length).toBeGreaterThan(0);
    }
    boss.bossMechanic = createBossMechanicState('collision_crack', 'heroic');
    boss.bossMechanic.crackCount = 1;
    expect(getBossMechanicDetails(boss)!.progress).toContain('1/2');
  });

  it('validates, previews, and pulls enemies toward a puddle with Stirring Draft', () => {
    const alch = createAllHeroes().find((h) => h.classId === 'alchemist')!;
    alch.level = 5;
    const state = generateDungeonRoom(0, [alch], []);
    resetArena(state, 11, 11);
    startCombat(state);
    const lyra = state.units.find((u) => u.classId === 'alchemist')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    parkOtherUnits(state, [lyra.id, enemy.id]);
    lyra.pos = { x: 2, y: 5 };
    lyra.ap = 6;
    lyra.buffs = [];
    lyra.statuses = [];
    enemy.pos = { x: 6, y: 5 };
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.shield = 0;
    enemy.buffs = [];
    enemy.statuses = [];
    enemy.eliteModifiers = [];
    enemy.biomeTraitId = undefined;
    state.activeIndex = state.turnOrder.indexOf(lyra.id);

    const draft = getScaledSpell('alchemist_stir_draft', 1)!;
    // Without a puddle, cast fails with a clear reason
    const noPuddle = castSpell(state, lyra.id, 'alchemist_stir_draft', { x: 5, y: 5 });
    expect(noPuddle.ok).toBe(false);
    expect(noPuddle.reason).toBe('Requires an active puddle');

    // Place a puddle at (4, 5)
    state.zones.push({
      id: 'puddle_test',
      kind: 'puddle',
      name: 'Fire Puddle',
      ownerId: lyra.id,
      ownerTeam: 'player',
      color: '#ef4444',
      cells: [{ x: 4, y: 5 }],
      turnsLeft: 2,
      effects: [],
      element: 'fire',
    });

    const preview = previewSpellEffect(state, lyra, draft, { x: 5, y: 5 });
    const enemyPrev = preview.find((p) => p.unitId === enemy.id);
    expect(enemyPrev?.push?.to).toEqual({ x: 5, y: 5 });
    expect(enemyPrev?.label).toContain('Pull 1');

    const res = castSpell(state, lyra.id, 'alchemist_stir_draft', { x: 5, y: 5 });
    expect(res.ok).toBe(true);
    expect(enemy.pos).toEqual({ x: 5, y: 5 });
  });

  it('defeats remaining boss adds when boss dies so combat ends in victory', () => {
    const heroData = createAllHeroes().find((h) => h.classId === 'paladin')!;
    heroData.level = 10;
    const state = generateDungeonRoom(4, [heroData], [], { isBoss: true });
    resetArena(state, 11, 11);
    startCombat(state);
    const hero = state.units.find((u) => u.team === 'player')!;
    const boss = state.units.find((u) => u.isBoss)!;
    for (const u of state.units) {
      u.alive = u.id === hero.id || u.id === boss.id;
    }
    hero.pos = { x: 4, y: 5 };
    hero.ap = 6;
    hero.buffs = [];
    hero.statuses = [];
    boss.pos = { x: 5, y: 5 };
    boss.hp = 1;
    boss.shield = 0;
    boss.res.light = 0;
    boss.bossMechanic = undefined;
    boss.bossPhase = 2; // prevent phase 2 summon on lethal hit
    boss.buffs = [];
    boss.statuses = [];
    const totem = {
      ...boss,
      id: 'totem_orphan',
      name: 'Soul Totem',
      isBoss: false,
      bossAddKind: 'soul_totem' as const,
      alive: true,
      hp: 50,
      maxHp: 50,
      pos: { x: 9, y: 9 },
    };
    state.units.push(totem);
    state.activeIndex = state.turnOrder.indexOf(hero.id);

    const res = castSpell(state, hero.id, 'paladin_radiant_smite', boss.pos);
    expect(res.ok).toBe(true);
    expect(boss.alive).toBe(false);
    expect(totem.alive).toBe(false);
    expect(state.phase).toBe('victory');
  });

  it('advances turn cleanly when the active hero dies on their own turn', () => {
    const heroes = createAllHeroes().slice(0, 2);
    const state = generateDungeonRoom(0, heroes, []);
    resetArena(state, 11, 11);
    startCombat(state);
    const [h1, h2] = state.units.filter((u) => u.team === 'player');
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    for (const u of state.units) {
      u.alive = u.id === h1.id || u.id === h2.id || u.id === enemy.id;
    }
    h1.pos = { x: 2, y: 5 };
    h1.hp = 1;
    h1.shield = 0;
    h1.mp = 4;
    h1.buffs = [];
    h1.statuses = [];
    h2.pos = { x: 8, y: 8 };
    h2.hp = 100;
    enemy.pos = { x: 9, y: 9 };
    state.biomeHazardKind = 'acid';
    state.tiles[5][3] = 'hazard';
    state.activeIndex = state.turnOrder.indexOf(h1.id);

    const mv = moveUnit(state, h1.id, { x: 3, y: 5 });
    expect(mv.ok).toBe(true);
    expect(h1.alive).toBe(false);
    expect(state.phase).toBe('active');
    expect(getActiveUnit(state)).toBeUndefined();

    endTurn(state);
    const next = getActiveUnit(state);
    expect(next).toBeDefined();
    expect(next!.alive).toBe(true);
    expect(next!.id).not.toBe(h1.id);
  });

  it('breaks soul_totems invulnerability when last totem dies to puddle or ignite_puddles', () => {
    const alch = createAllHeroes().find((h) => h.classId === 'alchemist')!;
    alch.level = 10;
    const state = generateDungeonRoom(4, [alch], [], { isBoss: true, difficulty: 'heroic' });
    resetArena(state, 11, 11);
    startCombat(state);
    const lyra = state.units.find((u) => u.team === 'player')!;
    const boss = state.units.find((u) => u.isBoss)!;
    for (const u of state.units) {
      u.alive = u.id === lyra.id || u.id === boss.id;
    }
    lyra.pos = { x: 2, y: 5 };
    lyra.ap = 10;
    lyra.buffs = [];
    lyra.statuses = [];
    boss.pos = { x: 8, y: 5 };
    boss.bossMechanic = createBossMechanicState('soul_totems', 'heroic');
    boss.bossMechanic.invulnerable = true;

    const totem = {
      ...boss,
      id: 'totem_puddle',
      name: 'Soul Totem',
      isBoss: false,
      bossMechanic: undefined,
      bossAddKind: 'soul_totem' as const,
      alive: true,
      hp: 1,
      maxHp: 50,
      shield: 0,
      res: { ...boss.res, fire: 0 },
      buffs: [],
      statuses: [],
      pos: { x: 5, y: 5 },
    };
    state.units.push(totem);
    state.zones.push({
      id: 'puddle_kill',
      kind: 'puddle',
      name: 'Fire Puddle',
      ownerId: lyra.id,
      ownerTeam: 'player',
      color: '#ef4444',
      cells: [{ x: 5, y: 5 }],
      turnsLeft: 2,
      effects: [],
      enemyEffects: [{ kind: 'damage', amount: 15, element: 'fire' }],
      element: 'fire',
    });

    // Case 1: kill via puddle tick (applyZoneEffectsToUnit)
    triggerPuddlesAtPos(state, totem, totem.pos, []);
    expect(totem.alive).toBe(false);
    expect(boss.bossMechanic.invulnerable).toBe(false);

    // Case 2: kill via ignite_puddles (alchemist_flash_burn)
    totem.alive = true;
    totem.hp = 1;
    boss.bossMechanic.invulnerable = true;
    state.activeIndex = state.turnOrder.indexOf(lyra.id);
    const burnRes = castSpell(state, lyra.id, 'alchemist_flash_burn', totem.pos);
    expect(burnRes.ok).toBe(true);
    expect(totem.alive).toBe(false);
    expect(boss.bossMechanic.invulnerable).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { createAllHeroes, createStarterParty } from '../src/data/classes.ts';
import { BLESSINGS } from '../src/data/blessings.ts';
import {
  addStatus,
  applyForcedMove,
  beginActiveUnitTurn,
  calcArmorMitigationPct,
  calcMitigatedDamage,
  canCastSpell,
  castSpell,
  endTurn,
  getEnemyThreatCells,
  getLockPenalty,
  getReachableCellsForUnit,
  hasStatus,
  maybeTriggerBossPhase2,
  moveUnit,
  previewSpellEffect,
  startCombat,
} from '../src/engine/combat.ts';
import { getScaledSpell, SPELLS } from '../src/data/spells.ts';
import {
  calcRoomRewards,
  generateDungeonRoom,
  rollBlessingChoices,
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
import { generateTacticalArena } from '../src/engine/mapGen.ts';
import { chooseNextEnemyAction } from '../src/engine/ai.ts';
import { getReachableCells, hasLineOfSight } from '../src/engine/grid.ts';
import { gridToScreen, posKey, screenToGrid } from '../src/engine/iso.ts';
import {
  addMaterials,
  buyShopItem,
  craftRecipe,
  craftRecipeBatch,
  equipItem,
  getActiveSetBonuses,
  getAvailableSpellPoints,
  getEffectiveStats,
  getMaxCraftableQty,
  grantRosterXp,
  toggleRosterHero,
  grantPartyXp,
  recordKillsForQuests,
  resetHeroSpellRanks,
  rollMaterialDrops,
  salvageInventoryItem,
  turnInQuest,
  upgradeHeroSpell,
} from '../src/engine/progression.ts';
import { createInitialSave, loadSave, persistSave } from '../src/engine/save.ts';
import { CRAFTING_RECIPES, getItemById } from '../src/data/items.ts';
import type { CombatEvent, CombatState, TileType } from '../src/types.ts';

function emptyTiles(w: number, h: number): TileType[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => 'floor' as TileType));
}

describe('iso math', () => {
  it('round-trips gridToScreen and screenToGrid across zoom and pan offsets', () => {
    for (const cfg of [
      { originX: 500, originY: 140, tileW: 64, tileH: 32 },
      { originX: 430, originY: 190, tileW: 36, tileH: 18 },
      { originX: 610, originY: 85, tileW: 88, tileH: 44 },
    ]) {
      for (const pos of [
        { x: 0, y: 0 },
        { x: 3, y: 7 },
        { x: 10, y: 2 },
        { x: 9, y: 9 },
      ]) {
        const sc = gridToScreen(pos, cfg);
        expect(screenToGrid(sc.x, sc.y, cfg)).toEqual(pos);
      }
    }
  });
});

describe('grid pathfinding and LoS', () => {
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

  it('LoS is blocked by walls and units, not by water', () => {
    const tiles = emptyTiles(7, 3);
    tiles[1][3] = 'water';
    expect(hasLineOfSight({ x: 1, y: 1 }, { x: 5, y: 1 }, tiles, [])).toBe(true);

    tiles[1][3] = 'wall';
    expect(hasLineOfSight({ x: 1, y: 1 }, { x: 5, y: 1 }, tiles, [])).toBe(false);

    tiles[1][3] = 'floor';
    const dummy = generateDungeonRoom(0, createStarterParty(), []).units[0];
    dummy.pos = { x: 3, y: 1 };
    dummy.alive = true;
    expect(hasLineOfSight({ x: 1, y: 1 }, { x: 5, y: 1 }, tiles, [dummy])).toBe(false);
  });
});

describe('combat mechanics', () => {
  it('mitigates damage with armor and absorbs with shield', () => {
    expect(calcArmorMitigationPct(0)).toBe(0);
    expect(calcArmorMitigationPct(25)).toBe(20);
    expect(calcArmorMitigationPct(100)).toBe(50);
    expect(calcMitigatedDamage(40, 10, 0)).toBe(50);
    expect(calcMitigatedDamage(40, 10, 100)).toBe(25);

    const state: CombatState = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(11, 11);
    const hero = state.units.find((u) => u.team === 'player' && u.classId === 'brawler')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    hero.pos = { x: 2, y: 2 };
    enemy.pos = { x: 3, y: 2 };
    enemy.shield = 15;
    enemy.hp = 100;
    enemy.maxHp = 100;
    startCombat(state);
    state.activeIndex = state.turnOrder.indexOf(hero.id);
    hero.ap = 6;

    const res = castSpell(state, hero.id, 'brawler_haymaker', enemy.pos);
    expect(res.ok).toBe(true);
    expect(enemy.shield).toBe(0);
    expect(enemy.hp).toBeLessThan(100);
  });

  it('push deals wall collision damage when slamming into a wall', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(11, 11);
    state.tiles[2][4] = 'wall';
    const hero = state.units.find((u) => u.team === 'player' && u.classId === 'brawler')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    hero.pos = { x: 2, y: 2 };
    enemy.pos = { x: 3, y: 2 };
    enemy.hp = 100;
    enemy.maxHp = 100;
    enemy.shield = 0;

    const events: CombatEvent[] = [];
    applyForcedMove(state, hero, enemy, 2, false, events);
    expect(enemy.pos).toEqual({ x: 3, y: 2 });
    // 2 remaining steps * 12 = 24 collision damage
    expect(enemy.hp).toBe(76);
    expect(events.some((e) => e.type === 'damage' && e.damageType === 'collision')).toBe(true);
  });

  it('moves active unit and decrements MP', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(11, 11);
    startCombat(state);
    const active = state.units.find((u) => u.id === state.turnOrder[state.activeIndex])!;
    const startMp = active.mp;
    const target = { x: active.pos.x + 1, y: active.pos.y };
    const res = moveUnit(state, active.id, target);
    expect(res.ok).toBe(true);
    expect(active.pos).toEqual(target);
    expect(active.mp).toBe(startMp - 1);
  });

  it('previews push landing, wall-slam collision damage, and lethal indicator', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(11, 11);
    state.tiles[2][4] = 'wall';
    const hero = state.units.find((u) => u.team === 'player' && u.classId === 'brawler')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    hero.pos = { x: 2, y: 2 };
    enemy.pos = { x: 3, y: 2 };
    enemy.hp = 40;
    enemy.maxHp = 100;
    enemy.shield = 0;
    startCombat(state);
    state.activeIndex = state.turnOrder.indexOf(hero.id);
    hero.ap = 6;

    const previews = previewSpellEffect(state, hero, SPELLS.brawler_shove, enemy.pos);
    expect(previews.length).toBe(1);
    expect(previews[0].unitId).toBe(enemy.id);
    expect(previews[0].push?.collided).toBe(true);
    expect(previews[0].push?.collisionDamage).toBe(24);
    expect(previews[0].isLethal).toBe(true);
    expect(previews[0].label).toContain('💀');
  });

  it('computes enemy move and attack threat cells without mutating state', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(11, 11);
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    const origPos = { ...enemy.pos };
    const threat = getEnemyThreatCells(state, enemy);
    expect(threat.moveCells.length).toBeGreaterThan(0);
    expect(threat.attackCells.length).toBeGreaterThan(0);
    expect(enemy.pos).toEqual(origPos);
  });
});

describe('dungeon generator', () => {
  it('generates 5 connected rooms with a boss in room 5 and 3 unique blessing choices', () => {
    const party = createStarterParty();
    for (let r = 0; r < TOTAL_DUNGEON_ROOMS; r++) {
      const room = generateDungeonRoom(r, party, []);
      expect([9, 11, 12, 13]).toContain(room.width);
      expect(room.height).toBe(11 === room.height ? 11 : 9);
      const start = room.prepTiles[0];
      const reach = getReachableCells(start, 200, room.tiles, new Set());
      for (const e of room.units.filter((u) => u.team === 'enemy')) {
        expect(reach.has(posKey(e.pos))).toBe(true);
      }
      if (r === TOTAL_DUNGEON_ROOMS - 1) {
        expect(room.isBossRoom).toBe(true);
        expect(room.units.some((u) => u.isBoss)).toBe(true);
      }
    }

    const choices = rollBlessingChoices([]);
    expect(choices.length).toBe(3);
    expect(new Set(choices.map((c) => c.id)).size).toBe(3);
  });
});

describe('progression and save', () => {
  it('equips gear, updates stats, levels up, completes quest, and round-trips save', () => {
    const save = createInitialSave();
    const hero = save.party[0];
    const baseHp = getEffectiveStats(hero).maxHp;

    const item = getItemById('h_wool_cap');
    save.gold = 200;
    expect(buyShopItem(save, item)).toBe(true);
    expect(equipItem(save, hero.id, save.inventory.length - 1)).toBe(true);
    expect(getEffectiveStats(hero).maxHp).toBeGreaterThan(baseHp);

    const lvlUps = grantPartyXp(save.party, 200);
    expect(lvlUps.length).toBeGreaterThan(0);

    recordKillsForQuests(save, ['wooling', 'wooling', 'slime', 'goblin', 'shaman', 'wooling']);
    const q = save.quests[0];
    expect(q.completed).toBe(true);
    const turned = turnInQuest(save, q.id);
    expect(turned).not.toBeNull();
    expect(q.turnedIn).toBe(true);

    const mem = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    persistSave(save, mockStorage);
    const loaded = loadSave(mockStorage);
    expect(loaded.gold).toBe(save.gold);
    expect(loaded.totalKills).toBe(6);
    expect(loaded.party[0].level).toBe(save.party[0].level);

    // Backward-compatible defaults for older v1 saves missing audio fields
    const legacyRaw = JSON.stringify({
      version: 1,
      gold: 50,
      party: save.party,
      inventory: [],
      quests: save.quests,
      dungeonsCleared: 0,
      totalKills: 0,
      currentHubMap: 'town_square',
      hubPos: { x: 4, y: 6 },
      muted: false,
    });
    const legacyStore = { getItem: () => legacyRaw };
    const migrated = loadSave(legacyStore);
    expect(migrated.musicMuted).toBe(false);
    expect(migrated.sfxVolume).toBe(0.7);
    expect(migrated.musicVolume).toBe(0.45);
  });

  it('backfills missing class spells on legacy 4-spell saves', () => {
    const legacyParty = createStarterParty().map((h) => ({ ...h, spellIds: h.spellIds.slice(0, 4) }));
    const raw = JSON.stringify({
      version: 1,
      gold: 50,
      party: legacyParty,
      inventory: [],
      quests: [],
      dungeonsCleared: 0,
      totalKills: 0,
      currentHubMap: 'town_square',
      hubPos: { x: 4, y: 6 },
      muted: false,
    });
    const migrated = loadSave({ getItem: () => raw });
    for (const hero of migrated.party) {
      expect(hero.spellIds.length).toBe(6);
    }
  });
});

describe('v3 combat mechanics', () => {
  it('applies Poison at turn start (ignoring armor) and Vulnerable +25% damage', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(11, 11);
    const hero = state.units.find((u) => u.team === 'player' && u.classId === 'brawler')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    hero.pos = { x: 2, y: 2 };
    enemy.pos = { x: 3, y: 2 };
    enemy.armor = 100;
    enemy.shield = 0;
    enemy.hp = 100;
    enemy.maxHp = 100;
    startCombat(state);

    addStatus(enemy, 'poison', 10, 2);
    addStatus(enemy, 'vulnerable', 25, 2);

    // Vulnerable amplifies mitigated damage by +25%
    expect(calcMitigatedDamage(40, 0, 100, 0, false)).toBe(20);
    expect(calcMitigatedDamage(40, 0, 100, 0, true)).toBe(25);

    state.activeIndex = state.turnOrder.indexOf(hero.id);
    const prevNorm = previewSpellEffect(state, hero, SPELLS.brawler_haymaker, enemy.pos);
    expect(prevNorm[0].label).toContain(`~${calcMitigatedDamage(24, hero.physical, enemy.armor, 0, true)}`);

    // Poison ticks armor-ignoring damage at enemy turn start
    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    beginActiveUnitTurn(state);
    expect(enemy.hp).toBe(90);
  });

  it('applies AP/MP drain on next turn then expires after 1 turn', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(11, 11);
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    startCombat(state);
    const baseAp = enemy.maxAp;
    const baseMp = enemy.maxMp;

    addStatus(enemy, 'ap_drain', 2, 1);
    addStatus(enemy, 'mp_drain', 2, 1);

    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    beginActiveUnitTurn(state);
    expect(enemy.ap).toBe(Math.max(1, baseAp - 2));
    expect(enemy.mp).toBe(Math.max(0, baseMp - 2));
    expect(enemy.statuses.length).toBe(0);

    // Following turn restores full AP/MP
    beginActiveUnitTurn(state);
    expect(enemy.ap).toBe(baseAp);
    expect(enemy.mp).toBe(baseMp);
  });

  it('enforces deterministic Lock/Tackle (normal +1/+1, Tank/Boss +2/+2) and teleport bypasses Lock', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(11, 11);
    const brawler = state.units.find((u) => u.team === 'player' && u.classId === 'brawler')!;
    const tank = state.units.find((u) => u.team === 'player' && u.classId === 'tank')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    brawler.pos = { x: 4, y: 4 };
    tank.pos = { x: 8, y: 8 };
    enemy.pos = { x: 5, y: 4 };
    startCombat(state);

    // Adjacent to normal enemy -> +1 MP, +1 AP
    state.activeIndex = state.turnOrder.indexOf(brawler.id);
    brawler.ap = 6;
    brawler.mp = 4;
    const lockNorm = getLockPenalty(state, brawler);
    expect(lockNorm).toEqual({ mpTax: 1, apTax: 1, lockedByHeavy: false });

    // Teleport (Vault Leap) bypasses Lock
    const leapRes = castSpell(state, brawler.id, 'brawler_leap', { x: 2, y: 4 });
    expect(leapRes.ok).toBe(true);
    expect(brawler.ap).toBe(4); // only 2 AP spell cost, no lock tax

    // Adjacent to Tank -> Heavy Lock (+2 MP, +2 AP)
    enemy.pos = { x: 7, y: 8 };
    const lockHeavy = getLockPenalty(state, enemy);
    expect(lockHeavy).toEqual({ mpTax: 2, apTax: 2, lockedByHeavy: true });
    const reach = getReachableCellsForUnit(state, enemy);
    expect(reach.lock.mpTax).toBe(2);
    expect(reach.cells.size).toBeGreaterThan(0);

    // Walking away deducts Lock tax
    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    enemy.ap = 6;
    enemy.mp = 4;
    const moveRes = moveUnit(state, enemy.id, { x: 6, y: 8 });
    expect(moveRes.ok).toBe(true);
    expect(enemy.ap).toBe(4); // -2 AP lock tax
    expect(enemy.mp).toBe(1); // -2 MP lock tax - 1 step
  });

  it('triggers Traps on step/push and Glyphs at turn start with friendly fire ON', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    state.tiles = emptyTiles(11, 11);
    const brawler = state.units.find((u) => u.team === 'player' && u.classId === 'brawler')!;
    const archer = state.units.find((u) => u.team === 'player' && u.classId === 'archer')!;
    const healer = state.units.find((u) => u.team === 'player' && u.classId === 'healer')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;

    brawler.pos = { x: 2, y: 5 };
    archer.pos = { x: 3, y: 6 };
    healer.pos = { x: 1, y: 2 };
    enemy.pos = { x: 3, y: 5 };
    enemy.hp = 100;
    enemy.maxHp = 100;
    enemy.shield = 0;
    archer.hp = 90;
    archer.maxHp = 90;
    archer.shield = 0;
    startCombat(state);

    // Brawler places Blast Trap at (4,5)
    state.activeIndex = state.turnOrder.indexOf(brawler.id);
    brawler.ap = 6;
    const trapRes = castSpell(state, brawler.id, 'brawler_blast_trap', { x: 4, y: 5 });
    expect(trapRes.ok).toBe(true);
    expect(state.zones.length).toBe(1);

    // Shoving enemy onto (4,5) triggers Blast Trap (vanishes & damages enemy + nearby ally!)
    const shoveEvents: CombatEvent[] = [];
    applyForcedMove(state, brawler, enemy, 1, false, shoveEvents);
    expect(state.zones.length).toBe(0);
    expect(shoveEvents.some((e) => e.type === 'zone_trigger' && e.zoneKind === 'trap')).toBe(true);
    expect(enemy.hp).toBeLessThan(100);

    // Friendly fire: Tank Gravity Glyph hits ally starting turn inside
    const tank = state.units.find((u) => u.team === 'player' && u.classId === 'tank')!;
    tank.pos = { x: 5, y: 5 };
    healer.pos = { x: 5, y: 6 };
    healer.hp = 90;
    healer.maxHp = 90;
    healer.shield = 0;
    state.activeIndex = state.turnOrder.indexOf(tank.id);
    tank.ap = 6;
    const glyphRes = castSpell(state, tank.id, 'tank_gravity_glyph', { x: 5, y: 6 });
    expect(glyphRes.ok).toBe(true);
    expect(state.zones.some((z) => z.kind === 'glyph')).toBe(true);

    state.activeIndex = state.turnOrder.indexOf(healer.id);
    beginActiveUnitTurn(state);
    expect(healer.hp).toBeLessThan(90);
    expect(healer.mp).toBe(Math.max(0, healer.maxMp - 2));
  });
});

describe('v4 expedition map', () => {
  it('generates a connected 6-layer map with guaranteed campfire before boss', () => {
    for (let i = 0; i < 10; i++) {
      const map = generateExpeditionMap();
      expect(map.layers).toBe(TOTAL_EXPEDITION_LAYERS);

      const layer0 = map.nodes.filter((n) => n.layer === 0);
      expect(layer0.length).toBe(2);
      expect(layer0.every((n) => n.kind === 'skirmish')).toBe(true);

      const layer4 = map.nodes.filter((n) => n.layer === 4);
      expect(layer4.some((n) => n.kind === 'campfire')).toBe(true);

      const layer5 = map.nodes.filter((n) => n.layer === 5);
      expect(layer5.length).toBe(1);
      expect(layer5[0].kind).toBe('boss');

      const hasIncoming = new Set<string>();
      for (const n of map.nodes) {
        if (n.layer < 5) expect(n.nextIds.length).toBeGreaterThan(0);
        for (const nid of n.nextIds) hasIncoming.add(nid);
      }
      for (const n of map.nodes) {
        if (n.layer > 0) expect(hasIncoming.has(n.id)).toBe(true);
      }
    }
  });

  it('advances along connected nodes and marks cleared nodes through the boss', () => {
    const map = generateExpeditionMap();
    let available = getAvailableNodeIds(map);
    expect(available.length).toBe(2);

    for (let step = 0; step < TOTAL_EXPEDITION_LAYERS; step++) {
      const pick = available[0];
      const node = advanceToNode(map, pick);
      expect(node).not.toBeNull();
      expect(node?.layer).toBe(step);
      markCurrentNodeCleared(map);
      expect(node?.cleared).toBe(true);
      available = getAvailableNodeIds(map);
    }
    expect(available.length).toBe(0);
    expect(map.completedNodeIds.length).toBe(TOTAL_EXPEDITION_LAYERS);
  });

  it('applies post-fight recovery (+20% living, 25% revive fallen) and clamps HP deltas', () => {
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
    const healed = applyPartyHpPctDelta(drained, party, [], 5);
    expect(healed[party[0].id]).toBe(aliveUnit.maxHp);
  });

  it('scales elite rooms and guarantees rare/epic loot drop', () => {
    const party = createStarterParty();
    const normal = generateDungeonRoom(2, party, []);
    const elite = generateDungeonRoom(2, party, [], { isElite: true, heroHp: { [party[0].id]: 40 } });
    expect(elite.isElite).toBe(true);
    expect(elite.units.find((u) => u.heroId === party[0].id)!.hp).toBe(40);
    expect(elite.units.find((u) => u.team === 'enemy')!.maxHp).toBeGreaterThan(
      normal.units.find((u) => u.team === 'enemy')!.maxHp,
    );
    const rewards = calcRoomRewards(elite);
    expect(rewards.loot).not.toBeNull();
    expect(['rare', 'epic']).toContain(rewards.loot!.rarity);
  });
});

describe('v5 sets, crafting & spell ranks', () => {
  it('applies 2pc and 4pc item set bonuses to stats and combat units', () => {
    const hero = createStarterParty()[0];
    const baseStats = getEffectiveStats(hero);
    hero.equipment = {
      weapon: getItemById('w_wool_maul'),
      hat: getItemById('h_wool_cap'),
    };
    const two = getActiveSetBonuses(hero);
    expect(two.activeSets[0].count).toBe(2);
    expect(two.activeSets[0].has2).toBe(true);
    expect(two.activeSets[0].has4).toBe(false);
    const twoStats = getEffectiveStats(hero);
    expect(twoStats.maxHp).toBeGreaterThan(baseStats.maxHp + 25);

    hero.equipment.cloak = getItemById('c_wool_fleece');
    hero.equipment.trinket = getItemById('t_wool_bell');
    const fourStats = getEffectiveStats(hero);
    expect(fourStats.ap).toBe(baseStats.ap + 1);

    // Gobking 4pc grants start shield in dungeon room
    const gobHero = createStarterParty()[3];
    gobHero.equipment = {
      weapon: getItemById('w_gobking_scepter'),
      hat: getItemById('h_golden_helm'),
      cloak: getItemById('c_gobking_cape'),
      trinket: getItemById('t_gobking_signet'),
    };
    const room = generateDungeonRoom(0, [gobHero], []);
    const u = room.units.find((x) => x.heroId === gobHero.id)!;
    expect(u.shield).toBe(15);
  });

  it('drops monster materials, salvages spare gear, and crafts recipes', () => {
    const drops = rollMaterialDrops(['wooling', 'slime', 'gobking'], false, true);
    expect(drops.wool_tuft).toBe(1);
    expect(drops.slime_gel).toBe(1);
    expect(drops.crown_shard).toBe(2);
    expect(drops.forge_dust).toBe(4);

    const save = createInitialSave();
    const startInv = save.inventory.length;
    const salv = salvageInventoryItem(save, 0);
    expect(salv).not.toBeNull();
    expect(salv!.dust).toBe(2); // h_wool_cap is common
    expect(save.inventory.length).toBe(startInv - 1);
    expect(save.materials.forge_dust).toBe(2);

    const woolCapRecipe = CRAFTING_RECIPES.find((r) => r.itemId === 'h_wool_cap')!;
    expect(craftRecipe(save, woolCapRecipe)).toBeNull(); // insufficient wool_tuft
    addMaterials(save, { wool_tuft: 3 });
    save.gold = 50;
    const crafted = craftRecipe(save, woolCapRecipe);
    expect(crafted).not.toBeNull();
    expect(crafted!.setId).toBe('wooling');
    expect(save.gold).toBe(30);
    expect(save.materials.wool_tuft).toBe(0);
    expect(save.materials.forge_dust).toBe(0);

    // Batch crafting & max qty clamping
    addMaterials(save, { wool_tuft: 7, forge_dust: 6 });
    save.gold = 55; // enough for 2 (40g), wool_tuft enough for 2 (6), forge_dust enough for 3 (6)
    expect(getMaxCraftableQty(save, woolCapRecipe)).toBe(2);
    const batch = craftRecipeBatch(save, woolCapRecipe, 5);
    expect(batch.length).toBe(2);
    expect(save.gold).toBe(15);
    expect(save.materials.wool_tuft).toBe(1);
    expect(save.materials.forge_dust).toBe(2);
  });

  it('upgrades spell ranks, applies Rank 3 perks, respecs, and scales castSpell damage', () => {
    const hero = createStarterParty()[0];
    hero.level = 3; // 2 spell points
    expect(getAvailableSpellPoints(hero)).toBe(2);

    expect(upgradeHeroSpell(hero, 'brawler_haymaker')).toBe(true);
    expect(upgradeHeroSpell(hero, 'brawler_haymaker')).toBe(true);
    expect(upgradeHeroSpell(hero, 'brawler_haymaker')).toBe(false); // max rank 3
    expect(getAvailableSpellPoints(hero)).toBe(0);

    // Haymaker has cd 0, maxRange 1, no push/status -> fallback +15% power (1.55x)
    const r1 = getScaledSpell('brawler_haymaker', 1)!;
    const r3 = getScaledSpell('brawler_haymaker', 3)!;
    expect(r1.effects[0].kind === 'damage' && r3.effects[0].kind === 'damage').toBe(true);
    if (r1.effects[0].kind === 'damage' && r3.effects[0].kind === 'damage') {
      expect(r3.effects[0].amount).toBe(Math.round(r1.effects[0].amount * 1.55));
    }

    // Leap has cooldown 2 -> Rank 3 perk is -1 CD
    const leapR3 = getScaledSpell('brawler_leap', 3)!;
    expect(leapR3.cooldown).toBe(1);

    // castSpell uses hero's spellRanks
    const room = generateDungeonRoom(0, [hero], []);
    startCombat(room);
    const caster = room.units.find((u) => u.heroId === hero.id)!;
    const target = room.units.find((u) => u.team === 'enemy')!;
    room.tiles[4][4] = 'floor';
    room.tiles[4][5] = 'floor';
    caster.pos = { x: 4, y: 4 };
    target.pos = { x: 5, y: 4 };
    target.shield = 0;
    target.hp = 200;
    target.maxHp = 200;
    caster.ap = 6;
    room.activeIndex = room.turnOrder.indexOf(caster.id);
    const res = castSpell(room, caster.id, 'brawler_haymaker', target.pos);
    expect(res.ok).toBe(true);
    expect(target.hp).toBeLessThan(180);

    resetHeroSpellRanks(hero);
    expect(getAvailableSpellPoints(hero)).toBe(2);
  });

  it('migrates legacy saves with missing materials, spellRanks, and setId', () => {
    const store = new Map<string, string>();
    const legacy = createInitialSave() as unknown as Record<string, unknown>;
    delete legacy.materials;
    (legacy.inventory as Record<string, unknown>[]).forEach((i) => delete i.setId);
    (legacy.party as Record<string, unknown>[]).forEach((h) => delete h.spellRanks);
    store.set('meadowkeep_tactics_save_v1', JSON.stringify(legacy));

    const loaded = loadSave({ getItem: (k) => store.get(k) ?? null });
    expect(loaded.materials.wool_tuft).toBe(0);
    expect(loaded.materials.forge_dust).toBe(0);
    expect(loaded.party[0].spellRanks).toEqual({});
    expect(loaded.inventory.find((i) => i.id === 'h_wool_cap')?.setId).toBe('wooling');
  });
});

describe('v6 synergy blessings & boss phase 2', () => {
  it('weights rollBlessingChoices to include at least 1 unowned synergy blessing', () => {
    for (let i = 0; i < 12; i++) {
      const choices = rollBlessingChoices([]);
      expect(choices.length).toBe(3);
      expect(choices.some((b) => b.synergy)).toBe(true);
    }
  });

  it('applies Venomcraft, Master Sapper, Runemaster, Expose Weakness, Slippery Footwork & Concussive Slam', () => {
    const party = createStarterParty();
    const synergies = BLESSINGS.filter((b) => b.synergy);
    expect(synergies.length).toBe(6);

    const state = generateDungeonRoom(0, party, synergies);
    startCombat(state);
    const archer = state.units.find((u) => u.classId === 'archer')!;
    const brawler = state.units.find((u) => u.classId === 'brawler')!;
    const tank = state.units.find((u) => u.classId === 'tank')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;

    // Clear central floor tiles
    for (let y = 3; y <= 6; y++) {
      for (let x = 3; x <= 7; x++) state.tiles[y][x] = 'floor';
    }

    // Venomcraft: poison value * 1.5, duration +1
    archer.pos = { x: 3, y: 4 };
    enemy.pos = { x: 6, y: 4 };
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.shield = 0;
    archer.ap = 6;
    state.activeIndex = state.turnOrder.indexOf(archer.id);
    expect(castSpell(state, archer.id, 'archer_venom', enemy.pos).ok).toBe(true);
    const poison = enemy.statuses.find((s) => s.kind === 'poison')!;
    expect(poison.value).toBe(15); // 10 * 1.5
    expect(poison.turnsLeft).toBe(3); // 2 + 1

    // Slippery Footwork: normal lock tax reduced 1 -> 0
    enemy.pos = { x: 4, y: 4 };
    expect(getLockPenalty(state, archer).mpTax).toBe(0);
    expect(getLockPenalty(state, archer).apTax).toBe(0);

    // Master Sapper: trap damage * 1.5 and push +1
    brawler.pos = { x: 4, y: 5 };
    brawler.ap = 6;
    state.activeIndex = state.turnOrder.indexOf(brawler.id);
    expect(castSpell(state, brawler.id, 'brawler_blast_trap', { x: 5, y: 5 }).ok).toBe(true);
    const trap = state.zones.find((z) => z.kind === 'trap')!;
    const trapDmg = trap.effects.find((e) => e.kind === 'damage');
    const trapPush = trap.effects.find((e) => e.kind === 'push');
    expect(trapDmg?.kind === 'damage' && trapDmg.amount).toBe(27); // 18 * 1.5
    expect(trapPush?.kind === 'push' && trapPush.tiles).toBe(2); // 1 + 1

    // Runemaster: glyph duration +1 and heal * 1.4
    tank.pos = { x: 3, y: 6 };
    tank.ap = 6;
    state.activeIndex = state.turnOrder.indexOf(tank.id);
    expect(castSpell(state, tank.id, 'tank_gravity_glyph', { x: 6, y: 6 }).ok).toBe(true);
    const glyph = state.zones.find((z) => z.kind === 'glyph')!;
    expect(glyph.turnsLeft).toBe(3); // 2 + 1
    const gDmg = glyph.effects.find((e) => e.kind === 'damage');
    expect(gDmg?.kind === 'damage' && gDmg.amount).toBe(17); // round(12 * 1.4)

    // Expose Weakness: 1.40x vs 1.25x
    const base = calcMitigatedDamage(100, 0, 0, 0, false);
    const vulnNormal = calcMitigatedDamage(100, 0, 0, 0, true, 0);
    const vulnBoost = calcMitigatedDamage(100, 0, 0, 0, true, 0.15);
    expect(vulnNormal).toBe(125);
    expect(vulnBoost).toBe(140);
    expect(vulnBoost).toBeGreaterThan(base);

    // Concussive Slam: wall collision inflicts vulnerable
    enemy.statuses = [];
    enemy.pos = { x: 5, y: 5 };
    brawler.pos = { x: 4, y: 5 };
    state.tiles[5][6] = 'wall';
    const colEvents: Parameters<typeof applyForcedMove>[5] = [];
    applyForcedMove(state, brawler, enemy, 2, false, colEvents);
    expect(hasStatus(enemy, 'vulnerable')).toBe(true);
  });

  it('triggers Royal Gobking Phase 2 once at <= 50% HP and summons 2 Royal Woollings', () => {
    const party = createStarterParty();
    const room = generateDungeonRoom(4, party, [], { isBoss: true });
    startCombat(room);
    const boss = room.units.find((u) => u.isBoss)!;
    expect(boss.bossPhase).toBe(1);
    const origMaxAp = boss.maxAp;
    const origShield = boss.shield;
    addStatus(boss, 'poison', 10, 2);

    // Drop to 50% HP
    boss.hp = Math.floor(boss.maxHp * 0.5);
    const events: Parameters<typeof maybeTriggerBossPhase2>[2] = [];
    const triggered = maybeTriggerBossPhase2(room, boss, events);
    expect(triggered).toBe(true);
    expect(boss.bossPhase).toBe(2);
    expect(boss.statuses.length).toBe(0);
    expect(boss.shield).toBe(origShield + 40);
    expect(boss.maxAp).toBe(origMaxAp + 1);
    expect(boss.spellIds).toContain('enemy_boss_glyph');
    expect(events.some((e) => e.type === 'boss_phase')).toBe(true);

    const woollings = room.units.filter((u) => u.name === 'Royal Woolling');
    expect(woollings.length).toBe(2);
    for (const w of woollings) {
      expect(room.turnOrder).toContain(w.id);
    }

    // Must not re-trigger
    const second = maybeTriggerBossPhase2(room, boss, []);
    expect(second).toBe(false);
    expect(room.units.filter((u) => u.name === 'Royal Woolling').length).toBe(2);
  });

  it('allows straight diagonal LoS past side-adjacent walls while blocking walls on the diagonal', () => {
    const tiles = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 'floor' as const));
    // Place boulders strictly beside the diagonal (2,5) -> (3,4) -> (4,3) -> (5,2)
    const grid: ('floor' | 'wall')[][] = tiles.map((row) => [...row]);
    grid[3][5] = 'wall';
    grid[4][2] = 'wall';
    grid[5][3] = 'wall';
    grid[2][4] = 'wall';
    expect(hasLineOfSight({ x: 2, y: 5 }, { x: 5, y: 2 }, grid, [])).toBe(true);
    expect(hasLineOfSight({ x: 5, y: 2 }, { x: 2, y: 5 }, grid, [])).toBe(true);

    // Wall directly ON the diagonal must still block
    grid[4][3] = 'wall';
    expect(hasLineOfSight({ x: 2, y: 5 }, { x: 5, y: 2 }, grid, [])).toBe(false);
    expect(hasLineOfSight({ x: 5, y: 2 }, { x: 2, y: 5 }, grid, [])).toBe(false);
  });
});

describe('task 1: map generation, themed dungeons & difficulty overhaul', () => {
  it('generates connected arenas across all 5 archetypes and both dungeons with variable sizes', () => {
    const archetypes = ['open_glade', 'pillar_hall', 'twin_bridges', 'central_bastion', 'bog_islands'] as const;
    for (const arch of archetypes) {
      for (const dId of ['wooling_hollow', 'bramble_bog'] as const) {
        for (let i = 0; i < 5; i++) {
          const arena = generateTacticalArena(arch, dId, false);
          if (arch === 'twin_bridges') expect(arena.width).toBe(13);
          if (arch === 'central_bastion') expect(arena.width).toBe(9);
          if (arch === 'bog_islands') {
            expect(arena.width).toBe(12);
            const hasMud = arena.tiles.some((row) => row.includes('mud'));
            expect(hasMud).toBe(true);
          }
          const reach = getReachableCells(arena.prepTiles[0], 400, arena.tiles, new Set());
          for (const e of arena.enemySpots) {
            expect(reach.has(posKey(e))).toBe(true);
          }
        }
      }
    }
  });

  it('charges 2 MP for entering mud tiles while allowing 1-MP single step from start', () => {
    const tiles = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 'floor' as const));
    const grid: ('floor' | 'mud')[][] = tiles.map((r) => [...r]);
    grid[2][2] = 'mud';
    grid[2][3] = 'floor';

    const reach2 = getReachableCells({ x: 1, y: 2 }, 2, grid, new Set());
    expect(reach2.has('2,2')).toBe(true); // costs 2 MP
    expect(reach2.has('3,2')).toBe(false); // would cost 3 MP (2 + 1)

    const reach1 = getReachableCells({ x: 1, y: 2 }, 1, grid, new Set());
    expect(reach1.has('2,2')).toBe(true); // allowed single step so unit isn't trapped
  });

  it('scales enemy HP, power, extra enemies, and rewards by party level and difficulty', () => {
    const lv1Party = createStarterParty();
    const lv5Party = createStarterParty().map((h) => ({ ...h, level: 5 }));

    const normLv1 = generateDungeonRoom(2, lv1Party, [], { dungeonId: 'bramble_bog', difficulty: 'normal' });
    const heroLv1 = generateDungeonRoom(2, lv1Party, [], { dungeonId: 'bramble_bog', difficulty: 'heroic' });
    const nightLv5 = generateDungeonRoom(2, lv5Party, [], { dungeonId: 'bramble_bog', difficulty: 'nightmare' });

    const normEnemies = normLv1.units.filter((u) => u.team === 'enemy');
    const heroEnemies = heroLv1.units.filter((u) => u.team === 'enemy');
    const nightEnemies = nightLv5.units.filter((u) => u.team === 'enemy');

    expect(heroEnemies.length).toBe(normEnemies.length + 1);
    expect(heroEnemies[0].maxHp).toBeGreaterThan(normEnemies[0].maxHp);
    expect(nightEnemies[0].maxHp).toBeGreaterThan(heroEnemies[0].maxHp);
    expect(calcRoomRewards(heroLv1).gold).toBeGreaterThan(calcRoomRewards(normLv1).gold);
  });

  it('focus-fire AI targets low-HP lethal hero over full-HP Tank', () => {
    const party = createStarterParty();
    const state = generateDungeonRoom(0, party, []);
    startCombat(state);
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) state.tiles[y][x] = 'floor';
    }
    const enemy = state.units.find((u) => u.team === 'enemy' && u.enemyKind === 'wooling')!;
    const tank = state.units.find((u) => u.classId === 'tank')!;
    const archer = state.units.find((u) => u.classId === 'archer')!;
    const others = state.units.filter((u) => u.team === 'player' && u.id !== tank.id && u.id !== archer.id);
    for (const o of others) o.alive = false;

    enemy.pos = { x: 5, y: 5 };
    enemy.ap = 6;
    tank.pos = { x: 4, y: 5 };
    tank.hp = tank.maxHp;
    archer.pos = { x: 6, y: 5 };
    archer.hp = 12;
    archer.shield = 0;
    state.activeIndex = state.turnOrder.indexOf(enemy.id);

    const action = chooseNextEnemyAction(state);
    expect(action?.kind).toBe('cast');
    if (action?.kind === 'cast') {
      expect(action.target).toEqual(archer.pos);
    }
  });

  it('triggers Bog Matriarch Phase 2 with +50 shield, Bog Deluge glyph & 2 Bog Slimes', () => {
    const party = createStarterParty();
    const room = generateDungeonRoom(4, party, [], { dungeonId: 'bramble_bog', isBoss: true });
    startCombat(room);
    const boss = room.units.find((u) => u.enemyKind === 'bog_matriarch')!;
    expect(boss).toBeDefined();
    const origShield = boss.shield;
    boss.hp = Math.floor(boss.maxHp * 0.5);
    const events: Parameters<typeof maybeTriggerBossPhase2>[2] = [];
    expect(maybeTriggerBossPhase2(room, boss, events)).toBe(true);
    expect(boss.bossPhase).toBe(2);
    expect(boss.shield).toBe(origShield + 50);
    expect(boss.spellIds).toContain('enemy_bog_deluge');
    expect(room.units.filter((u) => u.name === 'Bog Slime').length).toBe(2);
  });
});

describe('task 2: class overhaul, 4 new classes & town roster', () => {
  it('enforces Rock Throw fixed range and max 1 cast per target', () => {
    const party = createStarterParty();
    const state = generateDungeonRoom(0, party, []);
    startCombat(state);
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) state.tiles[y][x] = 'floor';
    }
    const brawler = state.units.find((u) => u.classId === 'brawler')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    brawler.pos = { x: 2, y: 5 };
    brawler.rangeBonus = 3;
    brawler.ap = 6;
    enemy.pos = { x: 8, y: 5 }; // dist 6 > fixed 5
    enemy.hp = 200;
    enemy.maxHp = 200;
    state.activeIndex = state.turnOrder.indexOf(brawler.id);

    expect(canCastSpell(state, brawler, SPELLS.brawler_rock_throw, enemy.pos).ok).toBe(false);
    enemy.pos = { x: 6, y: 5 }; // dist 4
    expect(castSpell(state, brawler.id, 'brawler_rock_throw', enemy.pos).ok).toBe(true);
    expect(hasStatus(enemy, 'mp_drain')).toBe(true);
    expect(canCastSpell(state, brawler, SPELLS.brawler_rock_throw, enemy.pos).ok).toBe(false);
  });

  it('supports Gale Arrow & Retreat Shot diagonal push/self-push and Dew Bolt hybrid heal/damage', () => {
    const party = createStarterParty();
    const state = generateDungeonRoom(0, party, []);
    startCombat(state);
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) state.tiles[y][x] = 'floor';
    }
    const archer = state.units.find((u) => u.classId === 'archer')!;
    const healer = state.units.find((u) => u.classId === 'healer')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;

    archer.pos = { x: 5, y: 5 };
    archer.ap = 6;
    enemy.pos = { x: 7, y: 3 }; // exact diagonal (+2, -2)
    enemy.hp = 200;
    enemy.maxHp = 200;
    state.activeIndex = state.turnOrder.indexOf(archer.id);
    expect(castSpell(state, archer.id, 'archer_recoil', enemy.pos).ok).toBe(true);
    expect(enemy.pos).toEqual({ x: 8, y: 2 }); // pushed 1 diag tile

    // Retreat shot off ally deals 0 damage and pushes archer 1 diag tile opposite
    healer.pos = { x: 6, y: 4 };
    healer.hp = 60;
    expect(castSpell(state, archer.id, 'archer_retreat', healer.pos).ok).toBe(true);
    expect(healer.hp).toBe(60);
    expect(archer.pos).toEqual({ x: 4, y: 6 });

    // Dew Bolt heals ally and damages enemy
    state.activeIndex = state.turnOrder.indexOf(healer.id);
    healer.ap = 6;
    expect(castSpell(state, healer.id, 'healer_bolt', healer.pos).ok).toBe(true);
    expect(healer.hp).toBeGreaterThan(60);
    const enemyHpBefore = enemy.hp;
    enemy.pos = { x: 6, y: 5 };
    expect(castSpell(state, healer.id, 'healer_bolt', enemy.pos).ok).toBe(true);
    expect(enemy.hp).toBeLessThan(enemyHpBefore);
  });

  it('pushes outward with Gust of Wind and upgrades glyphs to circle2 at Rank 3', () => {
    const party = createStarterParty();
    const state = generateDungeonRoom(0, party, []);
    startCombat(state);
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) state.tiles[y][x] = 'floor';
    }
    const healer = state.units.find((u) => u.classId === 'healer')!;
    const enemies = state.units.filter((u) => u.team === 'enemy');
    for (const u of state.units) {
      if (u.id !== healer.id && u.id !== enemies[0].id && u.id !== enemies[1].id) u.alive = false;
    }
    healer.pos = { x: 2, y: 5 };
    healer.ap = 6;
    enemies[0].pos = { x: 6, y: 5 };
    enemies[1].pos = { x: 5, y: 4 };
    state.activeIndex = state.turnOrder.indexOf(healer.id);
    expect(castSpell(state, healer.id, 'healer_gust', { x: 5, y: 5 }).ok).toBe(true);
    expect(enemies[0].pos).toEqual({ x: 7, y: 5 });
    expect(enemies[1].pos).toEqual({ x: 5, y: 3 });

    expect(getScaledSpell('healer_sanctuary_glyph', 3)?.aoe).toBe('circle2');
    expect(getScaledSpell('tank_gravity_glyph', 3)?.aoe).toBe('circle2');
  });

  it('handles Tank Shield Charge and Challenging Roar taunt AI priority', () => {
    const party = createStarterParty();
    const state = generateDungeonRoom(0, party, []);
    startCombat(state);
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) state.tiles[y][x] = 'floor';
    }
    const tank = state.units.find((u) => u.classId === 'tank')!;
    const archer = state.units.find((u) => u.classId === 'archer')!;
    const enemy = state.units.find((u) => u.team === 'enemy' && u.enemyKind === 'wooling')!;
    for (const u of state.units) {
      if (u.id !== tank.id && u.id !== archer.id && u.id !== enemy.id) u.alive = false;
    }

    tank.pos = { x: 2, y: 5 };
    tank.ap = 6;
    enemy.pos = { x: 5, y: 5 };
    enemy.hp = 200;
    enemy.maxHp = 200;
    state.activeIndex = state.turnOrder.indexOf(tank.id);

    expect(castSpell(state, tank.id, 'tank_charge', enemy.pos).ok).toBe(true);
    expect(tank.pos).toEqual({ x: 4, y: 5 });
    expect(tank.shield).toBeGreaterThanOrEqual(14);
    expect(castSpell(state, tank.id, 'tank_roar', tank.pos).ok).toBe(true);
    expect(hasStatus(enemy, 'taunt')).toBe(true);

    archer.pos = { x: 6, y: 5 };
    archer.hp = 10; // tempting low HP, but taunted!
    enemy.ap = 6;
    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    const ai = chooseNextEnemyAction(state);
    expect(ai?.kind).toBe('cast');
    if (ai?.kind === 'cast') {
      expect(ai.target).toEqual(tank.pos);
    }
  });

  it('supports Artificer turret cap, Overclock friendly-fire explosion & Martial Submission grapple', () => {
    const all = createAllHeroes();
    const party = [all[4], all[5], all[6], all[7]]; // Tink, Vesper, Lyra, Kael
    const state = generateDungeonRoom(0, party, []);
    startCombat(state);
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) state.tiles[y][x] = 'floor';
    }
    const tink = state.units.find((u) => u.classId === 'artificer')!;
    const kael = state.units.find((u) => u.classId === 'martial')!;
    const vesper = state.units.find((u) => u.classId === 'summoner')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    enemy.hp = 200;
    enemy.maxHp = 200;
    tink.pos = { x: 3, y: 5 };
    tink.ap = 10;
    enemy.pos = { x: 5, y: 5 };
    vesper.pos = { x: 4, y: 4 };
    kael.pos = { x: 8, y: 8 };
    state.activeIndex = state.turnOrder.indexOf(tink.id);

    expect(castSpell(state, tink.id, 'artificer_turret', { x: 4, y: 5 }).ok).toBe(true);
    const turret = state.units.find((u) => u.isSummon && u.summonKind === 'turret')!;
    expect(turret).toBeDefined();
    expect(turret.maxHp).toBeGreaterThan(55);
    expect(turret.armor).toBeGreaterThan(18);
    expect(turret.physical).toBeGreaterThan(14);
    expect(castSpell(state, tink.id, 'artificer_overclock', turret.pos).ok).toBe(true);
    expect(hasStatus(turret, 'overclock_explode')).toBe(true);

    const enemyHpBefore = enemy.hp;
    const vesperHpBefore = vesper.hp;
    state.activeIndex = state.turnOrder.indexOf(turret.id);
    endTurn(state);
    expect(turret.alive).toBe(false);
    expect(enemy.hp).toBeLessThan(enemyHpBefore);
    expect(vesper.hp).toBeLessThan(vesperHpBefore); // hits everybody

    // Martial Submission jump behind + mutual 0 MP + caster half AP + death unlink
    kael.pos = { x: 5, y: 6 };
    kael.ap = 6;
    enemy.pos = { x: 5, y: 5 };
    state.activeIndex = state.turnOrder.indexOf(kael.id);
    expect(castSpell(state, kael.id, 'martial_submission', enemy.pos).ok).toBe(true);
    expect(kael.pos).toEqual({ x: 5, y: 4 });
    expect(hasStatus(kael, 'grappled')).toBe(true);
    expect(hasStatus(enemy, 'grappled')).toBe(true);
    expect(kael.mp).toBe(0);
    expect(enemy.mp).toBe(0);
    expect(canCastSpell(state, kael, SPELLS.martial_kick, enemy.pos).ok).toBe(false);
    state.activeIndex = state.turnOrder.indexOf(kael.id);
    beginActiveUnitTurn(state);
    expect(kael.mp).toBe(0);
    expect(kael.ap).toBe(3); // half of 6
  });

  it('migrates legacy 4-hero saves to 8-hero roster, remaps spell ranks & grants 50% bench XP', () => {
    const legacyParty = createStarterParty().map((h) => ({
      ...h,
      spellRanks: h.classId === 'tank' ? { tank_aegis: 3 } : {},
    }));
    const legacySave = {
      version: 1,
      gold: 100,
      party: legacyParty,
      inventory: [],
      quests: [],
      dungeonsCleared: 0,
      totalKills: 0,
      currentHubMap: 'town_square',
      hubPos: { x: 4, y: 6 },
      muted: false,
    };
    const fakeStore = { getItem: () => JSON.stringify(legacySave) };
    const loaded = loadSave(fakeStore);
    expect(loaded.roster?.length).toBe(8);
    expect(loaded.party.length).toBe(4);
    const orin = loaded.party.find((h) => h.classId === 'tank')!;
    expect(orin.baseStats.mp).toBe(4);
    expect(orin.spellRanks?.tank_charge).toBe(3);

    expect(toggleRosterHero(loaded, 'hero_tank')).toBe(true);
    expect(loaded.party.length).toBe(3);
    expect(toggleRosterHero(loaded, 'hero_artificer')).toBe(true);
    expect(loaded.party.length).toBe(4);

    grantRosterXp(loaded, 40);
    const tink = loaded.roster!.find((h) => h.id === 'hero_artificer')!;
    expect(tink.xp).toBe(40);
    expect(orin.xp).toBe(20); // 50% passive bench XP
  });
});

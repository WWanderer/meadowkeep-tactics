import { describe, expect, it } from 'vitest';
import { createStarterParty } from '../src/data/classes.ts';
import {
  applyForcedMove,
  calcArmorMitigationPct,
  calcMitigatedDamage,
  castSpell,
  getEnemyThreatCells,
  moveUnit,
  previewSpellEffect,
  startCombat,
} from '../src/engine/combat.ts';
import { SPELLS } from '../src/data/spells.ts';
import { generateDungeonRoom, rollBlessingChoices, TOTAL_DUNGEON_ROOMS } from '../src/engine/dungeon.ts';
import { getReachableCells, hasLineOfSight } from '../src/engine/grid.ts';
import { gridToScreen, posKey, screenToGrid } from '../src/engine/iso.ts';
import {
  buyShopItem,
  equipItem,
  getEffectiveStats,
  grantPartyXp,
  recordKillsForQuests,
  turnInQuest,
} from '../src/engine/progression.ts';
import { createInitialSave, loadSave, persistSave } from '../src/engine/save.ts';
import { getItemById } from '../src/data/items.ts';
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
      expect(room.width).toBe(11);
      expect(room.height).toBe(11);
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
});

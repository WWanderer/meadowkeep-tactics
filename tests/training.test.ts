import { describe, expect, it, vi } from 'vitest';
import { createStarterParty } from '../src/data/classes.ts';
import { HUB_MAPS } from '../src/data/hubMaps.ts';
import { chooseNextEnemyAction } from '../src/engine/ai.ts';
import {
  addStatus,
  applyForcedMove,
  castSpell,
  endTurn,
  getActiveUnit,
  placeOrSwapUnitInPrep,
  startCombat,
} from '../src/engine/combat.ts';
import {
  createTrainingCombat,
  TRAINING_ARENA_SIZE,
  TRAINING_PILLARS,
} from '../src/engine/training.ts';
import { type CombatEvent, ELEMENT_ORDER } from '../src/types.ts';

describe('training gym', () => {
  it('connects town_square north exit to training_gym with a trainer NPC', () => {
    const town = HUB_MAPS.town_square;
    const gym = HUB_MAPS.training_gym;

    const northExits = town.exits.filter((e) => e.targetMap === 'training_gym');
    expect(northExits.length).toBe(2);
    for (const ex of northExits) {
      expect(town.tiles[ex.pos.y][ex.pos.x]).toBe('exit');
      expect(ex.pos.y).toBe(0);
    }

    const southExits = gym.exits.filter((e) => e.targetMap === 'town_square');
    expect(southExits.length).toBe(2);
    for (const ex of southExits) {
      expect(gym.tiles[ex.pos.y][ex.pos.x]).toBe('exit');
      expect(ex.pos.y).toBe(11);
    }

    const trainer = gym.npcs.find((n) => n.role === 'trainer');
    expect(trainer).toBeDefined();
  });

  it('builds a deterministic 12x12 arena with 4 pillars and configured punching bags', () => {
    const party = createStarterParty();
    const state = createTrainingCombat(party, { bagCount: 3, bagHp: 5000, bagResPct: 25 });

    expect(state.isTraining).toBe(true);
    expect(state.phase).toBe('prep');
    expect(state.width).toBe(TRAINING_ARENA_SIZE);
    expect(state.height).toBe(TRAINING_ARENA_SIZE);
    for (const p of TRAINING_PILLARS) {
      expect(state.tiles[p.y][p.x]).toBe('wall');
    }

    const bags = state.units.filter((u) => u.isTrainingDummy);
    expect(bags.length).toBe(3);
    for (const bag of bags) {
      expect(bag.team).toBe('enemy');
      expect(bag.hp).toBe(5000);
      expect(bag.maxHp).toBe(5000);
      expect(bag.ap).toBe(0);
      expect(bag.mp).toBe(0);
      expect(bag.spellIds).toEqual([]);
      expect(bag.guile).toBe(0);
      expect(bag.immobile).toBeFalsy();
      for (const el of ELEMENT_ORDER) {
        expect(bag.res[el]).toBe(25);
      }
    }
  });

  it('allows placing and swapping both heroes and bags on any floor tile in prep, rejecting walls', () => {
    const party = createStarterParty();
    const state = createTrainingCombat(party, { bagCount: 1, bagHp: 1000, bagResPct: 0 });
    const hero = state.units.find((u) => u.team === 'player')!;
    const bag = state.units.find((u) => u.isTrainingDummy)!;

    // Reject wall pillar & out-of-bounds
    expect(placeOrSwapUnitInPrep(state, hero.id, { x: 3, y: 3 })).toBe(false);
    expect(placeOrSwapUnitInPrep(state, bag.id, { x: 8, y: 8 })).toBe(false);
    expect(placeOrSwapUnitInPrep(state, bag.id, { x: -1, y: 0 })).toBe(false);

    // Move bag to open floor tile
    expect(placeOrSwapUnitInPrep(state, bag.id, { x: 2, y: 5 })).toBe(true);
    expect(bag.pos).toEqual({ x: 2, y: 5 });

    // Swap hero and bag
    const heroOld = { ...hero.pos };
    expect(placeOrSwapUnitInPrep(state, hero.id, { x: 2, y: 5 })).toBe(true);
    expect(hero.pos).toEqual({ x: 2, y: 5 });
    expect(bag.pos).toEqual(heroOld);
  });

  it('allows forced movement and wall collision damage on punching bags', () => {
    const party = createStarterParty();
    const state = createTrainingCombat(party, { bagCount: 1, bagHp: 1000, bagResPct: 0 });
    const bag = state.units.find((u) => u.isTrainingDummy)!;
    const hero = state.units.find((u) => u.team === 'player')!;

    // Place bag adjacent to pillar (3,3) and push west into it
    bag.pos = { x: 4, y: 3 };
    hero.pos = { x: 6, y: 3 };
    const startHp = bag.hp;
    const events: CombatEvent[] = [];
    applyForcedMove(state, hero, bag, 2, false, events);
    expect(bag.pos).toEqual({ x: 4, y: 3 });
    expect(events.some((e) => e.type === 'push' && e.collided)).toBe(true);
    expect(bag.hp).toBeLessThan(startHp);

    // Open-space pull east toward hero succeeds
    const pullEvents: CombatEvent[] = [];
    applyForcedMove(state, hero, bag, 1, true, pullEvents);
    expect(bag.pos).toEqual({ x: 5, y: 3 });
  });

  it('auto-passes bag turns while ticking poisons/statuses', () => {
    const party = createStarterParty();
    const state = createTrainingCombat(party, { bagCount: 1, bagHp: 1000, bagResPct: 0 });
    const bag = state.units.find((u) => u.isTrainingDummy)!;
    // Deactivate other units so turn flow is deterministic between hero and bag
    for (const u of state.units) {
      if (u.id !== bag.id && u.id !== state.units[0].id) u.alive = false;
    }
    const hero = state.units[0];
    hero.initiative = 100;
    bag.initiative = 1;

    addStatus(bag, 'poison', 20, 2, { element: 'earth', sourceUnitId: hero.id });
    startCombat(state);
    expect(getActiveUnit(state)?.id).toBe(hero.id);

    // End hero turn -> bag turn starts and poison ticks
    endTurn(state);
    expect(getActiveUnit(state)?.id).toBe(bag.id);
    expect(chooseNextEnemyAction(state)).toBeNull();
    expect(bag.hp).toBe(980);

    // Ending bag turn returns control to hero without bag moving
    endTurn(state);
    expect(getActiveUnit(state)?.id).toBe(hero.id);
  });

  it('scales incoming spell damage by resistance preset (0%, 25%, 50%)', () => {
    const randSpy = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    try {
      const party = createStarterParty();
      const dmgByRes: number[] = [];

      for (const bagResPct of [0, 25, 50] as const) {
        const state = createTrainingCombat([party[0]], { bagCount: 1, bagHp: 5000, bagResPct });
        const hero = state.units.find((u) => u.team === 'player')!;
        const bag = state.units.find((u) => u.isTrainingDummy)!;
        hero.pos = { x: 5, y: 5 };
        bag.pos = { x: 6, y: 5 };
        hero.ap = 10;
        startCombat(state);
        const res = castSpell(state, hero.id, hero.spellIds[0], bag.pos);
        expect(res.ok).toBe(true);
        dmgByRes.push(5000 - bag.hp);
      }

      expect(dmgByRes[0]).toBeGreaterThan(dmgByRes[1]);
      expect(dmgByRes[1]).toBeGreaterThan(dmgByRes[2]);
      expect(dmgByRes[2]).toBe(Math.round(dmgByRes[0] * 0.5));
    } finally {
      randSpy.mockRestore();
    }
  });
});

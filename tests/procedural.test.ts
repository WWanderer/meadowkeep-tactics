import { describe, expect, it } from 'vitest';
import { ARCHETYPE_ORDER, MONSTER_ARCHETYPES } from '../src/data/archetypes.ts';
import { BIOME_ORDER, BIOME_TRAITS, BIOMES } from '../src/data/biomes.ts';
import {
  BOSS_MECHANIC_ORDER,
  BOSS_MECHANICS,
  createBossMechanicState,
  getBossMechanicObjective,
  shouldActivateBossMechanic,
} from '../src/data/bossMechanics.ts';
import { ELITE_MODIFIER_ORDER, ELITE_MODIFIERS, rollEliteModifiers } from '../src/data/eliteModifiers.ts';
import { getUnitSpell, SPELLS } from '../src/data/spells.ts';
import { applyDamageToUnit, applyForcedMove, beginActiveUnitTurn, castSpell, PLAYER_RES_CAP, simulateForcedMove, startCombat } from '../src/engine/combat.ts';
import { generateDungeonRoom } from '../src/engine/dungeon.ts';
import { getReachableCells, hasLineOfSight, isWalkableTile } from '../src/engine/grid.ts';
import { manhattan, posKey } from '../src/engine/iso.ts';
import { ALL_SILHOUETTES, ARENA_LABELS, generateTacticalArena, selectArenaSilhouette } from '../src/engine/mapGen.ts';
import { generateProceduralMonster } from '../src/engine/monsterGen.ts';
import {
  checkBossAddDeathMechanic,
  checkBossMechanicTileTrigger,
  checkBossThresholdTriggers,
  onBossTurnStartMechanic,
  spawnBossAdd,
} from '../src/engine/proceduralCombat.ts';
import { createAllHeroes, createStarterParty } from '../src/data/classes.ts';
import { ELEMENT_ORDER, type ArenaSilhouette, type CombatEvent, type CombatState, type TileType } from '../src/types.ts';

function seqRng(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('Design Doc 02: biomes, archetypes & scaling', () => {
  it('defines all 7 curated biomes with valid traits, elements, and arenas', () => {
    expect(BIOME_ORDER.length).toBe(7);
    for (const id of BIOME_ORDER) {
      const b = BIOMES[id];
      expect(b.id).toBe(id);
      expect(BIOME_TRAITS[b.biomeTraitId]).toBeDefined();
      expect(b.dominantElements.length).toBe(2);
      expect(b.preferredArenas.length).toBeGreaterThanOrEqual(2);
      for (const arch of ARCHETYPE_ORDER) {
        expect(b.archetypeWeights[arch]).toBeGreaterThan(0);
        expect(b.nameRoots[arch].length).toBeGreaterThan(0);
      }
    }
  });

  it('has valid modular spell IDs for all 7 archetypes', () => {
    expect(ARCHETYPE_ORDER.length).toBe(7);
    for (const id of ARCHETYPE_ORDER) {
      const a = MONSTER_ARCHETYPES[id];
      expect(SPELLS[a.signatureSpellId], `Missing ${a.signatureSpellId}`).toBeDefined();
      for (const sid of a.modularSpellPool) {
        expect(SPELLS[sid], `Missing ${sid}`).toBeDefined();
      }
    }
  });

  it('scales procedural monsters accurately by party level, difficulty, biome, and elite', () => {
    const norm = generateProceduralMonster({
      biomeId: 'ashen_foundry',
      archetypeId: 'bruiser',
      partyLevel: 1,
      difficulty: 'normal',
      index: 0,
      pos: { x: 5, y: 5 },
      rng: seqRng([0.1, 0.2, 0.3, 0.4]),
    });
    expect(norm.maxHp).toBe(85);
    expect(norm.biomeTraitId).toBe('tempered');
    expect(norm.res.fire).toBe(35); // +20 dominant + 15 tempered
    expect(norm.res.water).toBe(-20); // weak element
    expect(getUnitSpell(norm, norm.spellIds[0])?.element).toBe(norm.element);

    const highElite = generateProceduralMonster({
      biomeId: 'moonlit_thicket',
      archetypeId: 'assassin',
      partyLevel: 12,
      difficulty: 'nightmare',
      index: 0,
      pos: { x: 5, y: 5 },
      isElite: true,
      rng: seqRng([0.1, 0.2, 0.3, 0.4, 0.5]),
    });
    expect(highElite.isElite).toBe(true);
    expect(highElite.maxHp).toBeGreaterThan(norm.maxHp * 4);
    expect(highElite.mp).toBeGreaterThanOrEqual(5); // mobile + partyLevel >= 10
    expect(highElite.ap).toBeGreaterThanOrEqual(8); // base 6 + nightmare elite 1 + lvl>=12 1
    expect(highElite.eliteModifiers?.length).toBeGreaterThanOrEqual(2);
    for (const el of ELEMENT_ORDER) {
      expect(highElite.res[el]).toBeGreaterThanOrEqual(-35);
      expect(highElite.res[el]).toBeLessThanOrEqual(60);
    }
  });
});

describe('Design Doc 02: elite modifiers', () => {
  it('defines 14 modifiers and never rolls conflicting pairs', () => {
    expect(ELITE_MODIFIER_ORDER.length).toBe(14);
    for (let i = 0; i < 40; i++) {
      const n1 = rollEliteModifiers('normal', 1);
      expect(n1.length).toBe(1);
      const n4 = rollEliteModifiers('normal', 4);
      expect(n4.length).toBe(2);
      const h = rollEliteModifiers('heroic', 5);
      expect(h.length).toBe(2);
      const nm = rollEliteModifiers('nightmare', 5);
      expect(nm.length).toBeGreaterThanOrEqual(2);
      expect(nm.length).toBeLessThanOrEqual(3);
      expect(!(nm.includes('juggernaut') && nm.includes('phase_step'))).toBe(true);
      for (const id of nm) {
        expect(ELITE_MODIFIERS[id]).toBeDefined();
      }
    }
  });

  it('applies juggernaut displacement immunity and bulwark start-of-turn shield', () => {
    const state = generateDungeonRoom(0, createStarterParty(), []);
    const hero = state.units.find((u) => u.team === 'player')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    hero.pos = { x: 4, y: 5 };
    enemy.pos = { x: 5, y: 5 };
    enemy.eliteModifiers = ['juggernaut', 'bulwark'];
    enemy.shield = 0;
    enemy.buffs = [];
    enemy.statuses = [];
    state.biomeHazardKind = undefined;
    startCombat(state);

    applyForcedMove(state, hero, enemy, 2, false, []);
    expect(enemy.pos).toEqual({ x: 5, y: 5 });

    state.activeIndex = state.turnOrder.indexOf(enemy.id);
    beginActiveUnitTurn(state);
    expect(enemy.shield).toBe(Math.round(enemy.maxHp * 0.18));
  });
});

describe('Design Doc 02: boss invulnerability mechanics', () => {
  it('activates only on Heroic Lv.5+ and all Nightmare runs', () => {
    expect(BOSS_MECHANIC_ORDER.length).toBe(8);
    expect(shouldActivateBossMechanic('normal', 20)).toBe(false);
    expect(shouldActivateBossMechanic('heroic', 4)).toBe(false);
    expect(shouldActivateBossMechanic('heroic', 5)).toBe(true);
    expect(shouldActivateBossMechanic('nightmare', 1)).toBe(true);
  });

  it('blocks damage while invulnerable and resolves Elemental Resonance & Conduit', () => {
    const party = createStarterParty();
    for (const h of party) h.level = 6;
    const state: CombatState = generateDungeonRoom(4, party, [], {
      dungeonId: 'obsidian_spire',
      difficulty: 'heroic',
      isBoss: true,
    });
    const boss = state.units.find((u) => u.isBoss)!;
    boss.bossMechanic = createBossMechanicState('elemental_resonance', 'heroic');
    expect(boss.bossMechanic.invulnerable).toBe(true);
    expect(getBossMechanicObjective(boss)).toContain('2 elements');

    const beforeHp = boss.hp;
    const evs: CombatEvent[] = [];
    applyDamageToUnit(boss, 30, 'fire', evs, 'fire');
    expect(boss.hp).toBe(beforeHp);
    expect(boss.bossMechanic.invulnerable).toBe(true);

    applyDamageToUnit(boss, 30, 'water', evs, 'water');
    expect(boss.bossMechanic.invulnerable).toBe(false);
    expect(boss.bossMechanic.vulnerableTurnsLeft).toBe(BOSS_MECHANICS.elemental_resonance.vulnerableTurns);

    // Next turn counts down and resets invulnerability
    onBossTurnStartMechanic(state, boss, evs);
    expect(boss.bossMechanic.invulnerable).toBe(true);

    // Conduit mechanic
    boss.bossMechanic = createBossMechanicState('glyph_conduit', 'nightmare');
    boss.bossMechanic.conduitPos = { ...boss.pos };
    checkBossMechanicTileTrigger(state, boss, evs);
    expect(boss.bossMechanic.invulnerable).toBe(false);
  });

  it('triggers HP threshold Soul Totems at 66% and unlocks when totems die', () => {
    const state = generateDungeonRoom(4, createStarterParty(), [], {
      dungeonId: 'sunken_ossuary',
      difficulty: 'nightmare',
      isBoss: true,
    });
    startCombat(state);
    const boss = state.units.find((u) => u.isBoss)!;
    boss.bossMechanic = createBossMechanicState('soul_totems', 'nightmare');
    boss.hp = Math.floor(boss.maxHp * 0.6);

    const evs: CombatEvent[] = [];
    checkBossThresholdTriggers(state, boss, evs);
    expect(boss.bossMechanic.invulnerable).toBe(true);
    const totems = state.units.filter((u) => u.bossAddKind === 'soul_totem');
    expect(totems.length).toBeGreaterThanOrEqual(2);

    for (const t of totems) {
      t.alive = false;
      t.hp = 0;
      checkBossAddDeathMechanic(state, t, evs);
    }
    expect(boss.bossMechanic.invulnerable).toBe(false);
  });

  it('resolves sacrificial_link only when Link Minion dies within 2 tiles of boss', () => {
    const state = generateDungeonRoom(4, createStarterParty(), [], {
      dungeonId: 'sunken_ossuary',
      difficulty: 'heroic',
      isBoss: true,
    });
    state.tiles = Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => 'floor' as const));
    state.width = 12;
    state.height = 12;
    state.zones = [];
    state.biomeHazardKind = undefined;
    startCombat(state);
    const boss = state.units.find((u) => u.isBoss)!;
    for (const u of state.units) {
      u.alive = u.id === boss.id;
    }
    boss.pos = { x: 5, y: 5 };
    boss.bossMechanic = createBossMechanicState('sacrificial_link', 'heroic');

    const evs: CombatEvent[] = [];
    const farMinion = spawnBossAdd(state, boss, 'link_minion', { x: 9, y: 5 }, evs);
    farMinion.alive = false;
    farMinion.hp = 0;
    checkBossAddDeathMechanic(state, farMinion, evs);
    expect(boss.bossMechanic.invulnerable).toBe(true);
    const replacement = state.units.find((u) => u.alive && u.bossAddKind === 'link_minion')!;
    expect(replacement).toBeDefined();

    replacement.pos = { x: 7, y: 5 }; // distance 2
    replacement.alive = false;
    replacement.hp = 0;
    checkBossAddDeathMechanic(state, replacement, evs);
    expect(boss.bossMechanic.invulnerable).toBe(false);
    expect(boss.bossMechanic.vulnerableTurnsLeft).toBe(BOSS_MECHANICS.sacrificial_link.vulnerableTurns);
  });

  it('rotates range_ward between close (>=4) and far (<=2) phases', () => {
    const state = generateDungeonRoom(4, createStarterParty(), [], {
      dungeonId: 'ashen_foundry',
      difficulty: 'heroic',
      isBoss: true,
    });
    state.tiles = Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => 'floor' as const));
    state.width = 12;
    state.height = 12;
    state.zones = [];
    state.biomeHazardKind = undefined;
    startCombat(state);
    const boss = state.units.find((u) => u.isBoss)!;
    const hero = state.units.find((u) => u.team === 'player')!;
    for (const u of state.units) {
      u.alive = u.id === boss.id || u.id === hero.id;
    }
    boss.pos = { x: 5, y: 5 };
    boss.bossMechanic = createBossMechanicState('range_ward', 'heroic');
    const evs: CombatEvent[] = [];

    // Close ward: range 2 blocked, range 4 breaks
    hero.pos = { x: 3, y: 5 };
    applyDamageToUnit(boss, 20, 'fire', evs, 'fire', hero);
    expect(boss.bossMechanic.invulnerable).toBe(true);
    hero.pos = { x: 1, y: 5 };
    applyDamageToUnit(boss, 20, 'fire', evs, 'fire', hero);
    expect(boss.bossMechanic.invulnerable).toBe(false);

    // Flip to far ward: range 4 blocked, range 2 breaks
    boss.bossMechanic.invulnerable = true;
    onBossTurnStartMechanic(state, boss, evs);
    expect(boss.bossMechanic.rangeWardPhase).toBe('far');
    hero.pos = { x: 1, y: 5 };
    applyDamageToUnit(boss, 20, 'fire', evs, 'fire', hero);
    expect(boss.bossMechanic.invulnerable).toBe(true);
    hero.pos = { x: 3, y: 5 };
    applyDamageToUnit(boss, 20, 'fire', evs, 'fire', hero);
    expect(boss.bossMechanic.invulnerable).toBe(false);
  });

  it('breaks collision_crack via collision, 2x poison cracks, or unstable rune tile', () => {
    const state = generateDungeonRoom(4, createStarterParty(), [], {
      dungeonId: 'ashen_foundry',
      difficulty: 'heroic',
      isBoss: true,
    });
    state.tiles = Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => 'floor' as const));
    state.width = 12;
    state.height = 12;
    state.zones = [];
    state.biomeHazardKind = undefined;
    startCombat(state);
    const boss = state.units.find((u) => u.isBoss)!;
    boss.pos = { x: 5, y: 5 };
    const evs: CombatEvent[] = [];

    // 1. Instant break via collision damage
    boss.bossMechanic = createBossMechanicState('collision_crack', 'heroic');
    applyDamageToUnit(boss, 15, 'collision', evs);
    expect(boss.bossMechanic.invulnerable).toBe(false);

    // 2. Two poison cracks break invulnerability
    boss.bossMechanic = createBossMechanicState('collision_crack', 'heroic');
    applyDamageToUnit(boss, 10, 'poison', evs, 'fire');
    expect(boss.bossMechanic.crackCount).toBe(1);
    expect(boss.bossMechanic.invulnerable).toBe(true);
    applyDamageToUnit(boss, 10, 'poison', evs, 'fire');
    expect(boss.bossMechanic.invulnerable).toBe(false);

    // 3. Stepping onto unstable rune breaks invulnerability
    boss.bossMechanic = createBossMechanicState('collision_crack', 'heroic');
    boss.bossMechanic.unstableRunePos = { ...boss.pos };
    checkBossMechanicTileTrigger(state, boss, evs);
    expect(boss.bossMechanic.invulnerable).toBe(false);
  });

  it('shatters crystalline_shell after exact hit count at 66% HP threshold', () => {
    const state = generateDungeonRoom(4, createStarterParty(), [], {
      dungeonId: 'obsidian_spire',
      difficulty: 'heroic',
      isBoss: true,
    });
    state.tiles = Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => 'floor' as const));
    state.width = 12;
    state.height = 12;
    state.zones = [];
    state.biomeHazardKind = undefined;
    startCombat(state);
    const boss = state.units.find((u) => u.isBoss)!;
    boss.pos = { x: 5, y: 5 };
    boss.bossMechanic = createBossMechanicState('crystalline_shell', 'heroic');
    boss.hp = Math.floor(boss.maxHp * 0.6);
    const hpAtThreshold = boss.hp;
    const evs: CombatEvent[] = [];

    checkBossThresholdTriggers(state, boss, evs);
    expect(boss.bossMechanic.invulnerable).toBe(true);
    expect(boss.bossMechanic.shellHitsLeft).toBe(6);

    for (let i = 0; i < 5; i++) {
      applyDamageToUnit(boss, 20, 'fire', evs, 'fire');
    }
    expect(boss.bossMechanic.shellHitsLeft).toBe(1);
    expect(boss.bossMechanic.invulnerable).toBe(true);
    expect(boss.hp).toBe(hpAtThreshold);

    applyDamageToUnit(boss, 20, 'fire', evs, 'fire');
    expect(boss.bossMechanic.shellHitsLeft).toBe(0);
    expect(boss.bossMechanic.invulnerable).toBe(false);
  });

  it('drains AP while blood_tether adds live and unlocks when both are defeated', () => {
    const state = generateDungeonRoom(4, createStarterParty(), [], {
      dungeonId: 'sunken_ossuary',
      difficulty: 'heroic',
      isBoss: true,
    });
    state.tiles = Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => 'floor' as const));
    state.width = 12;
    state.height = 12;
    state.zones = [];
    state.biomeHazardKind = undefined;
    startCombat(state);
    const boss = state.units.find((u) => u.isBoss)!;
    for (const u of state.units) {
      u.alive = u.id === boss.id;
    }
    boss.pos = { x: 5, y: 5 };
    boss.bossMechanic = createBossMechanicState('blood_tether', 'heroic');
    boss.hp = Math.floor(boss.maxHp * 0.6);
    const evs: CombatEvent[] = [];

    checkBossThresholdTriggers(state, boss, evs);
    expect(boss.bossMechanic.invulnerable).toBe(true);
    const tethers = state.units.filter((u) => u.alive && u.bossAddKind === 'blood_tether');
    expect(tethers.length).toBe(2);

    boss.ap = 6;
    onBossTurnStartMechanic(state, boss, evs);
    expect(boss.ap).toBe(5);

    tethers[0].alive = false;
    tethers[0].hp = 0;
    checkBossAddDeathMechanic(state, tethers[0], evs);
    expect(boss.bossMechanic.invulnerable).toBe(true);

    tethers[1].alive = false;
    tethers[1].hp = 0;
    checkBossAddDeathMechanic(state, tethers[1], evs);
    expect(boss.bossMechanic.invulnerable).toBe(false);
  });
});

describe('Design Doc 02: 9 non-rectangular procedural arenas', () => {
  it('generates all 9 silhouettes at 14x14..20x16, void-carved, connected, and hazard-safe', () => {
    expect(ALL_SILHOUETTES.length).toBe(9);
    for (const sil of ALL_SILHOUETTES) {
      const arena = generateTacticalArena(sil, 'ashen_foundry', false);
      expect(arena.width).toBeGreaterThanOrEqual(14);
      expect(arena.height).toBeGreaterThanOrEqual(14);
      expect(arena.width).toBeLessThanOrEqual(20);
      expect(arena.height).toBeLessThanOrEqual(16);

      // Has void carving for non-rectangular silhouette
      const voidCount = arena.tiles.flat().filter((t) => t === 'void').length;
      expect(voidCount).toBeGreaterThan(0);

      // Spawns are clean floor & connected
      const reach = getReachableCells(arena.prepTiles[0], 600, arena.tiles, new Set());
      for (const p of [...arena.prepTiles, ...arena.enemySpots]) {
        expect(arena.tiles[p.y][p.x]).toBe('floor');
        expect(isWalkableTile(arena.tiles[p.y][p.x])).toBe(true);
      }
      for (const p of [...arena.prepTiles.slice(1), ...arena.enemySpots]) {
        expect(reach.has(posKey(p))).toBe(true);
      }

      // Opening contact guardrail: average hero-to-enemy distance stays engageable
      const minDists = arena.prepTiles.slice(0, 4).map((h) =>
        Math.min(...arena.enemySpots.slice(0, 4).map((e) => manhattan(h, e))),
      );
      expect(minDists.every((d) => d <= 12)).toBe(true);
    }

    const sniperPick = selectArenaSilhouette(['sniper', 'hexer'], 'obsidian_spire', false, () => 0);
    expect(ALL_SILHOUETTES).toContain(sniperPick);
  });

  it('never repeats silhouettes across 5 rooms when excludeSilhouettes is tracked', () => {
    const used: ArenaSilhouette[] = [];
    for (let room = 0; room < 5; room++) {
      const pick = selectArenaSilhouette(['bruiser', 'sniper'], 'wooling_hollow', room === 4, () => 0, used);
      expect(used).not.toContain(pick);
      expect(ARENA_LABELS[pick]).toBeTruthy();
      used.push(pick);
    }
    expect(new Set(used).size).toBe(5);
  });
});

describe('Playtest fixes: summon elemental scaling & rebalance', () => {
  it('keeps Vesper elemental sprite fixed to water, grants +15% res (capped), and applies new CDs/HP', () => {
    expect(SPELLS.artificer_deploy_turret.cooldown).toBe(4);
    expect(SPELLS.artificer_deploy_beacon.cooldown).toBe(5);
    expect(SPELLS.summoner_summon_sprite.cooldown).toBe(4);
    expect(SPELLS.summoner_summon_golem.cooldown).toBe(5);

    const vesper = createAllHeroes().find((h) => h.classId === 'summoner')!;
    vesper.baseStats.elem.dark = 80;
    vesper.baseStats.elem.water = 0;
    vesper.baseStats.res.dark = 40;
    vesper.baseStats.res.fire = 10;

    const state = generateDungeonRoom(0, [vesper], []);
    state.tiles = Array.from({ length: state.height }, () =>
      Array.from({ length: state.width }, () => 'floor'),
    );
    const vUnit = state.units.find((u) => u.classId === 'summoner')!;
    for (const u of state.units) {
      if (u.id !== vUnit.id) u.pos = { x: 0, y: 0 };
    }
    vUnit.pos = { x: 4, y: 4 };
    startCombat(state);
    state.activeIndex = state.turnOrder.indexOf(vUnit.id);
    vUnit.ap = 6;

    const res = castSpell(state, vUnit.id, 'summoner_summon_sprite', { x: 5, y: 4 });
    expect(res.ok).toBe(true);
    const sprite = state.units.find((u) => u.isSummon && u.ownerUnitId === vUnit.id)!;
    expect(sprite.bestElement).toBe('water');
    expect(getUnitSpell(sprite, 'summon_sprite_dart')?.element).toBe('water');
    expect(sprite.res.fire).toBe(25); // 10 + 15
    expect(sprite.res.dark).toBe(PLAYER_RES_CAP); // capped at 50
    expect(sprite.maxHp).toBe(60 + Math.round(vUnit.maxHp * 0.45));
  });
});

describe('Diagonal push corner blocking', () => {
  it('blocks diagonal push when a unit or wall occupies an adjacent corner tile', () => {
    const party = createStarterParty();
    const state = generateDungeonRoom(0, party, []);
    state.tiles = Array.from({ length: state.height }, () =>
      Array.from({ length: state.width }, () => 'floor'),
    );
    const archer = state.units.find((u) => u.classId === 'archer')!;
    const blocker = state.units.find((u) => u.classId === 'paladin')!;
    const enemy = state.units.find((u) => u.team === 'enemy')!;
    for (const u of state.units) {
      if (u.id !== archer.id && u.id !== blocker.id && u.id !== enemy.id) u.alive = false;
    }

    archer.pos = { x: 4, y: 6 };
    enemy.pos = { x: 6, y: 4 }; // dir from archer = (+1, -1)
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.shield = 0;
    blocker.pos = { x: 6, y: 3 }; // orthogonal corner tile (enemy.x, enemy.y - 1)
    blocker.hp = 200;
    blocker.maxHp = 200;
    blocker.shield = 0;

    const preview = simulateForcedMove(state, archer, enemy, 1, false, { allowDiagonal: true });
    expect(preview.collided).toBe(true);
    expect(preview.to).toEqual({ x: 6, y: 4 });
    expect(preview.collisionDamage).toBeGreaterThan(0);

    applyForcedMove(state, archer, enemy, 1, false, [], { allowDiagonal: true });
    expect(enemy.pos).toEqual({ x: 6, y: 4 });
    expect(enemy.hp).toBe(200 - preview.collisionDamage);
    expect(blocker.hp).toBe(200 - Math.max(1, Math.round(preview.collisionDamage * 0.5)));

    // Also verify a wall on the other corner tile (enemy.x + 1, enemy.y) blocks
    blocker.alive = false;
    state.tiles[4][7] = 'wall';
    const hpBeforeWall = enemy.hp;
    const wallPrev = simulateForcedMove(state, archer, enemy, 1, false, { allowDiagonal: true });
    expect(wallPrev.collided).toBe(true);
    expect(wallPrev.to).toEqual({ x: 6, y: 4 });
    applyForcedMove(state, archer, enemy, 1, false, [], { allowDiagonal: true });
    expect(enemy.pos).toEqual({ x: 6, y: 4 });
    expect(enemy.hp).toBe(hpBeforeWall - wallPrev.collisionDamage);
  });

  it('allows line of sight across void chasms while walls still block LoS', () => {
    const grid: TileType[][] = Array.from({ length: 6 }, () =>
      Array.from({ length: 6 }, () => 'floor'),
    );
    grid[2][3] = 'void';
    expect(hasLineOfSight({ x: 1, y: 2 }, { x: 5, y: 2 }, grid, [])).toBe(true);
    grid[2][3] = 'wall';
    expect(hasLineOfSight({ x: 1, y: 2 }, { x: 5, y: 2 }, grid, [])).toBe(false);
  });
});

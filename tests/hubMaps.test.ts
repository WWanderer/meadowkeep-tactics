import { describe, expect, it } from 'vitest';
import { HUB_MAPS } from '../src/data/hubMaps.ts';
import { findPath, isWalkableTile } from '../src/engine/grid.ts';
import { posKey } from '../src/engine/iso.ts';
import { createInitialSave, loadSave } from '../src/engine/save.ts';

describe('hubMaps — Meadowkeep Square & Forge', () => {
  it('provides walkable paths from town_square spawn to exits, Elder Mirelle, Forge door, and Barnaby stall', () => {
    const town = HUB_MAPS.town_square;
    const npcBlocked = new Set(town.npcs.map((n) => posKey(n.pos)));

    // Training gym & dungeon gate exits
    for (const targetMap of ['training_gym', 'dungeon_gate'] as const) {
      const exits = town.exits.filter((e) => e.targetMap === targetMap);
      expect(exits.length).toBeGreaterThan(0);
      expect(exits.some((e) => findPath(town.spawnPos, e.pos, town.tiles, npcBlocked).length > 0)).toBe(true);
    }

    // Forge door approach
    const forgeDoor = town.interactables?.find((entry) => entry.id === 'forge_door');
    expect(forgeDoor?.targetMap).toBe('forge');
    expect(forgeDoor!.approachCells.some((c) => findPath(town.spawnPos, c, town.tiles, npcBlocked).length > 0)).toBe(true);

    // Elder Mirelle adjacency
    const elder = town.npcs.find((n) => n.id === 'npc_elder')!;
    const elderAdj = [
      { x: elder.pos.x + 1, y: elder.pos.y },
      { x: elder.pos.x - 1, y: elder.pos.y },
      { x: elder.pos.x, y: elder.pos.y + 1 },
      { x: elder.pos.x, y: elder.pos.y - 1 },
    ];
    expect(elderAdj.some((c) => findPath(town.spawnPos, c, town.tiles, npcBlocked).length > 0)).toBe(true);

    // Barnaby stall blocks counter cells while keeping approach cells walkable
    expect(town.tiles[2][9]).toBe('wall');
    expect(town.tiles[2][10]).toBe('wall');
    const stall = town.interactables?.find((entry) => entry.id === 'barnaby_stall');
    expect(stall?.npcId).toBe('npc_merchant');
    expect(stall!.approachCells.some((c) => findPath(town.spawnPos, c, town.tiles, npcBlocked).length > 0)).toBe(true);
  });

  it('connects cutaway indoor Forge map with Gear Anvil and round-trips to town_square', () => {
    const forge = HUB_MAPS.forge;
    const town = HUB_MAPS.town_square;
    expect(forge.backdropMode).toBe('void');
    const anvil = forge.npcs.find((n) => n.id === 'npc_anvil');
    expect(anvil).toBeDefined();
    expect(town.npcs.find((n) => n.id === 'npc_anvil')).toBeUndefined();

    const npcBlocked = new Set(forge.npcs.map((n) => posKey(n.pos)));
    const anvilAdj = [
      { x: anvil!.pos.x + 1, y: anvil!.pos.y },
      { x: anvil!.pos.x - 1, y: anvil!.pos.y },
      { x: anvil!.pos.x, y: anvil!.pos.y + 1 },
      { x: anvil!.pos.x, y: anvil!.pos.y - 1 },
    ];
    expect(anvilAdj.some((c) => findPath(forge.spawnPos, c, forge.tiles, npcBlocked).length > 0)).toBe(true);

    const townExits = forge.exits.filter((e) => e.targetMap === 'town_square');
    expect(townExits.length).toBeGreaterThan(0);
    for (const ex of townExits) {
      expect(findPath(forge.spawnPos, ex.pos, forge.tiles, npcBlocked).length).toBeGreaterThan(0);
      expect(isWalkableTile(town.tiles[ex.targetSpawn.y][ex.targetSpawn.x])).toBe(true);
    }
  });

  it('relocates legacy save hubPos off newly blocked cells back to spawnPos', () => {
    for (const badPos of [{ x: 1, y: 1 }, { x: 9, y: 2 }]) {
      const legacy = { ...createInitialSave(), currentHubMap: 'town_square' as const, hubPos: badPos };
      const storage = { getItem: () => JSON.stringify(legacy) };
      const loaded = loadSave(storage);
      expect(loaded.hubPos).toEqual(HUB_MAPS.town_square.spawnPos);
    }
  });
});
